"use strict";
const { ORDER_TYPES, ORDER_TRANSITIONS, PAYMENT_METHODS } = require("../models/constants");
const { badRequest, notFound, conflict, forbidden } = require("../utils/errors");
const { requireFields, optionalString, requireInt, requireEnum } = require("../utils/validation");
const { priceBreakdown, splitEvenly } = require("../utils/money");
const { nextId } = require("../utils/ids");
const audit = require("./auditService");
const inventory = require("./inventoryService");
const kitchen = require("./kitchenService");

function get(store, id) {
  const order = store.find("orders", id);
  if (!order) throw notFound(`Order ${id} not found`);
  return order;
}
function list(store, query = {}) {
  let items = [...store.orders];
  if (query.status) items = items.filter((o) => o.status === query.status);
  if (query.type) items = items.filter((o) => o.type === query.type);
  if (query.tableId) items = items.filter((o) => o.tableId === query.tableId);
  return items.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).map((o) => withTotals(o));
}

// Money maths. Prices are GST-inclusive; a discount reduces the payable
// total first, then the GST component is total/11 of what is actually paid.
function totals(order) {
  const subtotalCents = order.lines.reduce((s, l) => s + l.qty * l.unitPriceCents, 0);
  let discountCents = 0;
  if (order.discount) {
    discountCents = order.discount.type === "percent"
      ? Math.round((subtotalCents * order.discount.value) / 100)
      : Math.min(order.discount.value, subtotalCents);
  }
  const totalCents = subtotalCents - discountCents;
  const paidCents = (order.payments || []).reduce((s, p) => s + p.amountCents, 0);
  return {
    subtotalCents, discountCents, ...priceBreakdown(totalCents),
    paidCents, balanceCents: totalCents - paidCents,
  };
}
const withTotals = (order) => ({ ...order, totals: totals(order) });

function buildLine(store, input) {
  if (!input || !input.menuItemId) throw badRequest("Each line needs a menuItemId");
  const item = store.find("menuItems", input.menuItemId);
  if (!item) throw notFound(`Menu item ${input.menuItemId} not found`);
  if (!item.available) throw conflict(`"${item.name}" is currently unavailable (86'd)`);
  const qty = requireInt(input, "qty", { min: 1, max: 50 });
  // Snapshot name/price/allergens so later menu edits never rewrite history.
  return {
    menuItemId: item.id, name: item.name, qty,
    unitPriceCents: item.priceCents, allergens: [...item.allergens],
    notes: optionalString(input, "notes", { max: 200 }),
  };
}

function create(store, actor, body) {
  requireFields(body, ["type", "lines"]);
  const type = requireEnum(body, "type", ORDER_TYPES);
  if (!Array.isArray(body.lines) || !body.lines.length) throw badRequest("Order needs at least one line");
  let table = null;
  if (type === "dine_in") {
    if (!body.tableId) throw badRequest("Dine-in orders need a tableId");
    table = store.find("tables", body.tableId);
    if (!table) throw notFound(`Table ${body.tableId} not found`);
    if (table.status === "out_of_service") throw conflict(`Table ${table.label} is out of service`);
  }
  const now = new Date().toISOString();
  const order = {
    id: nextId(store, "ORD"), type,
    tableId: table ? table.id : null,
    guestName: optionalString(body, "guestName", { max: 80 }) || (type === "takeaway" ? "Takeaway guest" : "Walk-in"),
    status: "open",
    lines: body.lines.map((l) => buildLine(store, l)),
    discount: null, payments: [], createdAt: now, updatedAt: now,
  };
  store.orders.push(order);
  if (table && ["available", "reserved", "seated"].includes(table.status)) table.status = "ordering";
  audit.record(store, actor, "order.create", "order", order.id, `${type}, ${order.lines.length} line(s)`);
  return withTotals(order);
}

function addLine(store, actor, id, body) {
  const order = get(store, id);
  if (order.status !== "open") throw conflict(`Lines can only be added while the order is open (is "${order.status}")`);
  order.lines.push(buildLine(store, body));
  order.updatedAt = new Date().toISOString();
  audit.record(store, actor, "order.line.add", "order", order.id, body.menuItemId);
  return withTotals(order);
}
function removeLine(store, actor, id, index) {
  const order = get(store, id);
  if (order.status !== "open") throw conflict("Lines can only be removed while the order is open");
  if (!Number.isInteger(index) || index < 0 || index >= order.lines.length) throw badRequest("Line index out of range");
  if (order.lines.length === 1) throw badRequest("An order must keep at least one line; cancel it instead");
  const [removed] = order.lines.splice(index, 1);
  order.updatedAt = new Date().toISOString();
  audit.record(store, actor, "order.line.remove", "order", order.id, removed.name);
  return withTotals(order);
}

// Discounts: percent (0-100) or fixed cents. Anything over 20% needs a
// manager or admin — a common loss-prevention rule in hospitality.
function setDiscount(store, actor, id, body) {
  const order = get(store, id);
  if (["paid", "cancelled"].includes(order.status)) throw conflict(`Cannot discount a ${order.status} order`);
  requireFields(body, ["type", "value"]);
  const type = requireEnum(body, "type", ["percent", "fixed"]);
  const value = requireInt(body, "value", { min: 1, max: type === "percent" ? 100 : 1000000 });
  if (type === "percent" && value > 20 && !["manager", "admin"].includes(actor.role)) {
    throw forbidden("Discounts over 20% need a manager or admin");
  }
  order.discount = { type, value, reason: optionalString(body, "reason", { max: 120 }) };
  order.updatedAt = new Date().toISOString();
  audit.record(store, actor, "order.discount", "order", order.id, `${type} ${value}`);
  return withTotals(order);
}

function transition(store, actor, id, body) {
  requireFields(body, ["status"]);
  const to = body.status;
  const order = get(store, id);
  const allowed = ORDER_TRANSITIONS[order.status] || [];
  if (!allowed.includes(to)) {
    throw conflict(`Order cannot move from "${order.status}" to "${to}"`, { allowed });
  }
  if (to === "sent_to_kitchen") {
    // Fire: deduct ingredients (all-or-nothing) and queue a kitchen ticket.
    // If stock is short this throws before any state changes.
    inventory.deductForOrder(store, actor, order);
    kitchen.createTicket(store, actor, order, body.priority || "normal");
  }
  if (to === "cancelled" && order.status === "sent_to_kitchen") {
    const ticket = store.tickets.find((t) => t.orderId === order.id && t.status === "queued");
    if (ticket) { ticket.status = "cancelled"; inventory.restockForOrder(store, actor, order); }
  }
  if (to === "billed" && order.tableId) {
    const table = store.find("tables", order.tableId);
    if (table && ["ordering", "seated"].includes(table.status)) table.status = "billing";
  }
  order.status = to;
  order.updatedAt = new Date().toISOString();
  audit.record(store, actor, "order.transition", "order", order.id, `-> ${to}`);
  return withTotals(order);
}

// Record a payment (partial payments allowed for split bills). The order
// becomes paid exactly when payments cover the GST-inclusive total.
function pay(store, actor, id, body) {
  const order = get(store, id);
  if (!["served", "billed"].includes(order.status)) {
    throw conflict(`Order must be served or billed before payment (is "${order.status}")`);
  }
  requireFields(body, ["method", "amountCents"]);
  const method = requireEnum(body, "method", PAYMENT_METHODS);
  const amountCents = requireInt(body, "amountCents", { min: 1, max: 10000000 });
  const t = totals(order);
  if (amountCents > t.balanceCents) {
    throw badRequest(`Payment ${amountCents}c exceeds balance ${t.balanceCents}c`);
  }
  order.payments.push({ method, amountCents, at: new Date().toISOString() });
  const after = totals(order);
  if (after.balanceCents === 0) {
    order.status = "paid";
    if (order.tableId) {
      const table = store.find("tables", order.tableId);
      if (table && table.status === "billing") table.status = "cleaning";
    }
  }
  order.updatedAt = new Date().toISOString();
  audit.record(store, actor, "order.payment", "order", order.id, `${method} ${amountCents}c, balance ${after.balanceCents}c`);
  return withTotals(order);
}

// Split the payable total evenly; shares sum exactly to the total.
function splitEqual(store, id, body) {
  const order = get(store, id);
  const parts = requireInt(body || {}, "parts", { min: 2, max: 20 });
  const t = totals(order);
  return {
    orderId: order.id, totalCents: t.totalCents, gstCents: t.gstCents,
    shares: splitEvenly(t.totalCents, parts).map((amountCents, i) => ({ label: `Share ${i + 1}`, amountCents })),
  };
}
// Split by assigning whole lines to named guests. Any order-level discount
// is shared proportionally; rounding residue lands on the last guest so the
// shares always sum to the payable total.
function splitByItems(store, id, body) {
  const order = get(store, id);
  if (!body || !Array.isArray(body.assignments) || !body.assignments.length) {
    throw badRequest("Provide assignments: [{ label, lineIndexes: [0, 1] }]");
  }
  const seen = new Set();
  const shares = body.assignments.map((a) => {
    if (!a.label || !Array.isArray(a.lineIndexes) || !a.lineIndexes.length) {
      throw badRequest("Each assignment needs a label and at least one line index");
    }
    let subtotal = 0;
    for (const idx of a.lineIndexes) {
      if (!Number.isInteger(idx) || idx < 0 || idx >= order.lines.length) throw badRequest(`Line index ${idx} out of range`);
      if (seen.has(idx)) throw badRequest(`Line ${idx} is assigned to more than one guest`);
      seen.add(idx);
      subtotal += order.lines[idx].qty * order.lines[idx].unitPriceCents;
    }
    return { label: String(a.label), subtotalCents: subtotal };
  });
  if (seen.size !== order.lines.length) throw badRequest("Every line must be assigned to exactly one guest");
  const t = totals(order);
  let allocated = 0;
  shares.forEach((share, i) => {
    if (i === shares.length - 1) share.amountCents = t.totalCents - allocated;
    else {
      share.amountCents = t.subtotalCents === 0 ? 0
        : Math.round((share.subtotalCents / t.subtotalCents) * t.totalCents);
      allocated += share.amountCents;
    }
  });
  return { orderId: order.id, totalCents: t.totalCents, gstCents: t.gstCents, shares };
}

module.exports = { list, get, create, addLine, removeLine, setDiscount, transition, pay, splitEqual, splitByItems, totals, withTotals };
