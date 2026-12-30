"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { fresh, actor } = require("./helpers");
const menu = require("../src/services/menuService");
const inventory = require("../src/services/inventoryService");

test("menu lists seeded items and filters by category", () => {
  const s = fresh();
  assert.equal(menu.listItems(s).length, 14);
  assert.ok(menu.listItems(s, { categoryId: "CAT-3" }).every((i) => i.categoryId === "CAT-3"));
});
test("excludeAllergen returns only dishes without those allergens", () => {
  const s = fresh();
  const safe = menu.listItems(s, { excludeAllergen: "gluten,dairy" });
  assert.ok(safe.length > 0);
  assert.ok(safe.every((i) => !i.allergens.includes("gluten") && !i.allergens.includes("dairy")));
});
test("unavailable (86'd) items can be filtered out", () => {
  const s = fresh();
  const available = menu.listItems(s, { available: "true" });
  assert.ok(available.every((i) => i.available));
  assert.equal(menu.listItems(s).length, available.length + 1); // spicy salami pizza is 86'd
});
test("creating an item validates allergens and price", () => {
  const s = fresh(); const mgr = actor(s, "manager");
  assert.throws(() => menu.createItem(s, mgr,
    { categoryId: "CAT-2", name: "Bad Dish", priceCents: 2000, allergens: ["kryptonite"] }),
    (e) => e.status === 400);
  assert.throws(() => menu.createItem(s, mgr,
    { categoryId: "CAT-2", name: "Free Dish", priceCents: 0 }),
    (e) => e.status === 400);
});
test("duplicate menu item names conflict; unknown category is 404", () => {
  const s = fresh(); const mgr = actor(s, "manager");
  const existing = s.menuItems[0].name;
  assert.throws(() => menu.createItem(s, mgr, { categoryId: "CAT-1", name: existing, priceCents: 1000 }),
    (e) => e.status === 409);
  assert.throws(() => menu.createItem(s, mgr, { categoryId: "CAT-99", name: "New", priceCents: 1000 }),
    (e) => e.status === 404);
});
test("recipe lines must reference real ingredients", () => {
  const s = fresh();
  assert.throws(() => menu.createItem(s, actor(s, "manager"),
    { categoryId: "CAT-2", name: "Ghost Dish", priceCents: 2000, recipe: [{ ingredientId: "ING-99", qty: 1 }] }),
    (e) => e.status === 400);
});
test("updating price and availability sticks", () => {
  const s = fresh(); const mgr = actor(s, "manager");
  const item = menu.updateItem(s, mgr, "MNU-8", { priceCents: 2600, available: false });
  assert.equal(item.priceCents, 2600);
  assert.equal(item.available, false);
});
test("low-stock list flags ingredients at or below threshold", () => {
  const s = fresh();
  const low = inventory.lowStock(s).map((i) => i.id);
  assert.ok(low.includes("ING-4"));  // barramundi 7 <= 8
  assert.ok(low.includes("ING-12")); // avocado 5 <= 6
  assert.ok(!low.includes("ING-3")); // beef patties 24 > 10
});
test("stock adjustment needs a reason and cannot go negative", () => {
  const s = fresh(); const mgr = actor(s, "manager");
  assert.throws(() => inventory.adjust(s, mgr, { ingredientId: "ING-3", delta: -999, reason: "wastage" }),
    (e) => e.status === 409);
  const after = inventory.adjust(s, mgr, { ingredientId: "ING-3", delta: 12, reason: "delivery (sample)" });
  assert.equal(after.stockQty, 36);
});
test("deductForOrder is all-or-nothing when an ingredient is short", () => {
  const s = fresh(); const mgr = actor(s, "manager");
  const before = s.find("ingredients", "ING-5").stockQty;
  const order = { id: "ORD-X", lines: [{ menuItemId: "MNU-8", qty: 999 }] }; // needs 999 dough bases
  assert.throws(() => inventory.deductForOrder(s, mgr, order),
    (e) => e.status === 409 && e.details.shortages.length >= 1);
  assert.equal(s.find("ingredients", "ING-5").stockQty, before); // nothing deducted
});
test("deduction that crosses the threshold raises a low-stock alert", () => {
  const s = fresh(); const mgr = actor(s, "manager");
  // Burrata: 9 in stock, threshold 8. Firing 2 serves leaves 7 -> alert.
  const { alerts } = inventory.deductForOrder(s, mgr, { id: "ORD-Y", lines: [{ menuItemId: "MNU-2", qty: 2 }] });
  assert.equal(s.find("ingredients", "ING-2").stockQty, 7);
  assert.equal(alerts.length, 1);
  assert.match(alerts[0].message, /low/i);
});
