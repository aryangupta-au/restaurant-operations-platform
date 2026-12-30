"use strict";
const { ALLERGENS, MENU_STATIONS } = require("../models/constants");
const { badRequest, notFound, conflict } = require("../utils/errors");
const { requireFields, requireString, optionalString, requireInt, requireEnum } = require("../utils/validation");
const { isCents } = require("../utils/money");
const { nextId } = require("../utils/ids");
const audit = require("./auditService");

function validateAllergens(value) {
  if (value === undefined) return [];
  if (!Array.isArray(value)) throw badRequest("Field \"allergens\" must be an array");
  const unknown = value.filter((a) => !ALLERGENS.includes(a));
  if (unknown.length) throw badRequest(`Unknown allergen(s): ${unknown.join(", ")}`, { allowed: ALLERGENS });
  return [...new Set(value)];
}
function validateRecipe(store, value) {
  if (value === undefined) return [];
  if (!Array.isArray(value)) throw badRequest("Field \"recipe\" must be an array");
  return value.map((line) => {
    if (!line || !store.find("ingredients", line.ingredientId)) {
      throw badRequest(`Recipe ingredient ${line && line.ingredientId} not found`);
    }
    if (!(typeof line.qty === "number" && line.qty > 0)) {
      throw badRequest("Recipe quantities must be positive numbers");
    }
    return { ingredientId: line.ingredientId, qty: line.qty };
  });
}

const listCategories = (store) => [...store.categories].sort((a, b) => a.sortOrder - b.sortOrder);
function createCategory(store, actor, body) {
  requireFields(body, ["name"]);
  const name = requireString(body, "name", { max: 60 });
  if (store.categories.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
    throw conflict(`Category "${name}" already exists`);
  }
  const category = { id: nextId(store, "CAT"), name, sortOrder: store.categories.length + 1 };
  store.categories.push(category);
  audit.record(store, actor, "menu.category.create", "category", category.id, name);
  return category;
}

function listItems(store, query = {}) {
  let items = [...store.menuItems];
  if (query.categoryId) items = items.filter((i) => i.categoryId === query.categoryId);
  if (query.available !== undefined) items = items.filter((i) => i.available === (query.available === "true"));
  if (query.station) items = items.filter((i) => i.station === query.station);
  if (query.search) {
    const q = String(query.search).toLowerCase();
    items = items.filter((i) => i.name.toLowerCase().includes(q));
  }
  // ?excludeAllergen=peanut,gluten — dishes safe for a guest avoiding these.
  if (query.excludeAllergen) {
    const avoid = String(query.excludeAllergen).split(",").map((s) => s.trim()).filter(Boolean);
    items = items.filter((i) => !i.allergens.some((a) => avoid.includes(a)));
  }
  return items.sort((a, b) => a.name.localeCompare(b.name));
}
function getItem(store, id) {
  const item = store.find("menuItems", id);
  if (!item) throw notFound(`Menu item ${id} not found`);
  return item;
}
function createItem(store, actor, body) {
  requireFields(body, ["categoryId", "name", "priceCents"]);
  if (!store.find("categories", body.categoryId)) throw notFound(`Category ${body.categoryId} not found`);
  const name = requireString(body, "name", { max: 100 });
  if (store.menuItems.some((i) => i.name.toLowerCase() === name.toLowerCase())) {
    throw conflict(`Menu item "${name}" already exists`);
  }
  if (!isCents(body.priceCents) || body.priceCents === 0) {
    throw badRequest("Field \"priceCents\" must be a positive integer (GST-inclusive cents)");
  }
  const item = {
    id: nextId(store, "MNU"), categoryId: body.categoryId, name,
    description: optionalString(body, "description") || "",
    priceCents: body.priceCents,
    allergens: validateAllergens(body.allergens),
    available: body.available !== false,
    prepMinutes: body.prepMinutes === undefined ? 15 : requireInt(body, "prepMinutes", { min: 1, max: 120 }),
    station: body.station === undefined ? "pantry" : requireEnum(body, "station", MENU_STATIONS),
    recipe: validateRecipe(store, body.recipe),
  };
  store.menuItems.push(item);
  audit.record(store, actor, "menu.item.create", "menuItem", item.id, name);
  return item;
}
function updateItem(store, actor, id, body) {
  const item = getItem(store, id);
  if (body.priceCents !== undefined) {
    if (!isCents(body.priceCents) || body.priceCents === 0) throw badRequest("Field \"priceCents\" must be a positive integer");
    item.priceCents = body.priceCents;
  }
  if (body.available !== undefined) {
    if (typeof body.available !== "boolean") throw badRequest("Field \"available\" must be a boolean");
    item.available = body.available;
  }
  if (body.allergens !== undefined) item.allergens = validateAllergens(body.allergens);
  if (body.description !== undefined) item.description = optionalString(body, "description") || "";
  if (body.prepMinutes !== undefined) item.prepMinutes = requireInt(body, "prepMinutes", { min: 1, max: 120 });
  if (body.station !== undefined) item.station = requireEnum(body, "station", MENU_STATIONS);
  if (body.recipe !== undefined) item.recipe = validateRecipe(store, body.recipe);
  audit.record(store, actor, "menu.item.update", "menuItem", item.id);
  return item;
}
module.exports = { listCategories, createCategory, listItems, getItem, createItem, updateItem, validateAllergens };
