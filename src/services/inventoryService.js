"use strict";
const { badRequest, notFound, conflict } = require("../utils/errors");
const { requireFields, requireString } = require("../utils/validation");
const { nextId } = require("../utils/ids");
const audit = require("./auditService");

const withFlag = (i) => ({ ...i, lowStock: i.stockQty <= i.lowThreshold });
const list = (store) => store.ingredients.map(withFlag).sort((a, b) => a.name.localeCompare(b.name));
const lowStock = (store) => list(store).filter((i) => i.lowStock);
function get(store, id) {
  const ing = store.find("ingredients", id);
  if (!ing) throw notFound(`Ingredient ${id} not found`);
  return ing;
}
function create(store, actor, body) {
  requireFields(body, ["name", "unit"]);
  const ing = {
    id: nextId(store, "ING"),
    name: requireString(body, "name", { max: 80 }),
    unit: requireString(body, "unit", { max: 20 }),
    stockQty: typeof body.stockQty === "number" && body.stockQty >= 0 ? body.stockQty : 0,
    lowThreshold: typeof body.lowThreshold === "number" && body.lowThreshold >= 0 ? body.lowThreshold : 0,
  };
  store.ingredients.push(ing);
  audit.record(store, actor, "inventory.create", "ingredient", ing.id, ing.name);
  return withFlag(ing);
}
// Manual adjustment (delivery received, wastage, stocktake correction).
// Stock can never go negative; a reason is mandatory for the audit trail.
function adjust(store, actor, body) {
  requireFields(body, ["ingredientId", "delta", "reason"]);
  const ing = get(store, body.ingredientId);
  if (typeof body.delta !== "number" || body.delta === 0) throw badRequest("Field \"delta\" must be a non-zero number");
  const reason = requireString(body, "reason", { max: 120 });
  if (ing.stockQty + body.delta < 0) {
    throw conflict(`Adjustment would take ${ing.name} below zero (have ${ing.stockQty} ${ing.unit})`);
  }
  ing.stockQty += body.delta;
  audit.record(store, actor, "inventory.adjust", "ingredient", ing.id, `${body.delta > 0 ? "+" : ""}${body.delta} ${ing.unit}: ${reason}`);
  maybeAlert(store, ing);
  return withFlag(ing);
}
function maybeAlert(store, ing) {
  if (ing.stockQty > ing.lowThreshold) return null;
  const alert = {
    id: nextId(store, "ALT"), at: new Date().toISOString(), type: "low_stock",
    ingredientId: ing.id,
    message: `${ing.name} is low: ${ing.stockQty} ${ing.unit} left (threshold ${ing.lowThreshold})`,
  };
  store.alerts.push(alert);
  return alert;
}
// Deduct recipe ingredients for an order's lines, all-or-nothing: if any
// ingredient is short, nothing is deducted and the shortages are reported,
// so the kitchen never starts a dish it cannot finish.
function deductForOrder(store, actor, order) {
  const needs = new Map();
  for (const line of order.lines) {
    const item = store.find("menuItems", line.menuItemId);
    for (const r of (item && item.recipe) || []) {
      needs.set(r.ingredientId, (needs.get(r.ingredientId) || 0) + r.qty * line.qty);
    }
  }
  const shortages = [];
  for (const [ingredientId, qty] of needs) {
    const ing = get(store, ingredientId);
    if (ing.stockQty < qty) shortages.push({ ingredientId, name: ing.name, needed: qty, have: ing.stockQty, unit: ing.unit });
  }
  if (shortages.length) {
    throw conflict("Insufficient ingredient stock to fire this order", { shortages });
  }
  const alerts = [];
  for (const [ingredientId, qty] of needs) {
    const ing = get(store, ingredientId);
    ing.stockQty -= qty;
    const alert = maybeAlert(store, ing);
    if (alert) alerts.push(alert);
  }
  audit.record(store, actor, "inventory.deduct", "order", order.id,
    [...needs.entries()].map(([id, q]) => `${id} x${q}`).join(", ") || "no recipe ingredients");
  return { deducted: [...needs.entries()].map(([ingredientId, qty]) => ({ ingredientId, qty })), alerts };
}
// Reverse a deduction when a fired-but-not-started order is cancelled.
function restockForOrder(store, actor, order) {
  for (const line of order.lines) {
    const item = store.find("menuItems", line.menuItemId);
    for (const r of (item && item.recipe) || []) {
      const ing = store.find("ingredients", r.ingredientId);
      if (ing) ing.stockQty += r.qty * line.qty;
    }
  }
  audit.record(store, actor, "inventory.restock", "order", order.id, "order cancelled before preparation");
}
module.exports = { list, lowStock, get, create, adjust, deductForOrder, restockForOrder };
