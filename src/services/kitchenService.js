"use strict";
const config = require("../config");
const { TICKET_TRANSITIONS, TICKET_PRIORITIES } = require("../models/constants");
const { notFound, conflict, badRequest } = require("../utils/errors");
const { requireFields, requireEnum } = require("../utils/validation");
const { nextId } = require("../utils/ids");
const { addMinutes, minutesBetween } = require("../utils/time");
const audit = require("./auditService");

const PRIORITY_WEIGHT = { rush: 0, high: 1, normal: 2 };
const OPEN = ["queued", "preparing"];

// A ticket is created when an order is fired to the kitchen. Its promised
// ready time is queuedAt + the longest prep time on the ticket (dishes cook
// in parallel across stations).
function createTicket(store, actor, order, priority = "normal") {
  if (!TICKET_PRIORITIES.includes(priority)) throw badRequest(`Priority must be one of: ${TICKET_PRIORITIES.join(", ")}`);
  const items = order.lines.map((line) => {
    const item = store.find("menuItems", line.menuItemId);
    return {
      menuItemId: line.menuItemId, name: line.name, qty: line.qty,
      station: item ? item.station : "pantry",
      prepMinutes: item ? item.prepMinutes : 15,
      notes: line.notes || null,
    };
  });
  const queuedAt = new Date();
  const longest = Math.max(...items.map((i) => i.prepMinutes), 0);
  const table = order.tableId ? store.find("tables", order.tableId) : null;
  const ticket = {
    id: nextId(store, "TKT"), orderId: order.id,
    tableLabel: table ? table.label : "Takeaway",
    priority, status: "queued", items,
    queuedAt: queuedAt.toISOString(),
    dueAt: addMinutes(queuedAt, longest).toISOString(),
    startedAt: null, readyAt: null, servedAt: null,
  };
  store.tickets.push(ticket);
  audit.record(store, actor, "kitchen.ticket.create", "ticket", ticket.id, `order ${order.id}, due ${ticket.dueAt}`);
  return ticket;
}

function decorate(ticket, now = new Date()) {
  const due = new Date(ticket.dueAt);
  const slaDeadline = addMinutes(due, config.kitchenSlaGraceMinutes);
  const finishedAt = ticket.readyAt ? new Date(ticket.readyAt) : null;
  const breached = finishedAt ? finishedAt > slaDeadline : OPEN.includes(ticket.status) && now > slaDeadline;
  return {
    ...ticket,
    waitMinutes: minutesBetween(new Date(ticket.queuedAt), finishedAt || now),
    slaBreached: breached,
  };
}

// Live queue: rush first, then high, then oldest normal ticket.
function queue(store, query = {}) {
  let items = store.tickets.filter((t) => OPEN.includes(t.status) || t.status === "ready");
  if (query.station) items = items.filter((t) => t.items.some((i) => i.station === query.station));
  return items
    .sort((a, b) => PRIORITY_WEIGHT[a.priority] - PRIORITY_WEIGHT[b.priority] ||
      new Date(a.queuedAt) - new Date(b.queuedAt))
    .map((t) => decorate(t));
}
function list(store, query = {}) {
  let items = [...store.tickets];
  if (query.status) items = items.filter((t) => t.status === query.status);
  return items.sort((a, b) => new Date(b.queuedAt) - new Date(a.queuedAt)).map((t) => decorate(t));
}
function get(store, id) {
  const t = store.find("tickets", id);
  if (!t) throw notFound(`Kitchen ticket ${id} not found`);
  return t;
}

// Ticket progress mirrors onto its order so floor staff see one status.
const ORDER_SYNC = { preparing: "preparing", ready: "ready", served: "served", cancelled: "cancelled" };
function transition(store, actor, id, body) {
  requireFields(body, ["status"]);
  const to = body.status;
  const ticket = get(store, id);
  const allowed = TICKET_TRANSITIONS[ticket.status] || [];
  if (!allowed.includes(to)) {
    throw conflict(`Ticket cannot move from "${ticket.status}" to "${to}"`, { allowed });
  }
  const now = new Date().toISOString();
  ticket.status = to;
  if (to === "preparing") ticket.startedAt = now;
  if (to === "ready") ticket.readyAt = now;
  if (to === "served") ticket.servedAt = now;
  const order = store.find("orders", ticket.orderId);
  if (order && ORDER_SYNC[to] && !["paid", "billed"].includes(order.status)) {
    order.status = ORDER_SYNC[to];
    order.updatedAt = now;
  }
  audit.record(store, actor, "kitchen.ticket.transition", "ticket", ticket.id, `-> ${to}`);
  return decorate(ticket);
}
function setPriority(store, actor, id, body) {
  requireFields(body, ["priority"]);
  const ticket = get(store, id);
  ticket.priority = requireEnum(body, "priority", TICKET_PRIORITIES);
  audit.record(store, actor, "kitchen.ticket.priority", "ticket", ticket.id, ticket.priority);
  return decorate(ticket);
}
function slaSummary(store, now = new Date()) {
  const all = store.tickets.filter((t) => t.status !== "cancelled").map((t) => decorate(t, now));
  const finished = all.filter((t) => t.readyAt);
  const breached = all.filter((t) => t.slaBreached);
  const avgPrepMinutes = finished.length
    ? Math.round((finished.reduce((s, t) => s + t.waitMinutes, 0) / finished.length) * 10) / 10
    : null;
  return {
    tickets: all.length, open: all.filter((t) => OPEN.includes(t.status)).length,
    breached: breached.length,
    slaMetPercent: all.length ? Math.round(((all.length - breached.length) / all.length) * 1000) / 10 : null,
    avgPrepMinutes,
  };
}
module.exports = { createTicket, queue, list, get, transition, setPriority, slaSummary, decorate };
