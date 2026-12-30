"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { fresh, actor } = require("./helpers");
const orders = require("../src/services/orderService");
const { gstComponent, splitEvenly } = require("../src/utils/money");

const takeaway = (s, lines) =>
  orders.create(s, actor(s, "waiter"), { type: "takeaway", guestName: "Test", lines });

test("GST component of a GST-inclusive total is total/11", () => {
  assert.equal(gstComponent(1100), 100); // A$11.00 incl. A$1.00 GST
  assert.equal(gstComponent(4900), 445);
  assert.equal(gstComponent(0), 0);
});
test("order totals break down subtotal, GST and ex-GST", () => {
  const s = fresh();
  const o = takeaway(s, [{ menuItemId: "MNU-8", qty: 2 }]); // 2 x A$24.00
  assert.equal(o.totals.subtotalCents, 4800);
  assert.equal(o.totals.totalCents, 4800);
  assert.equal(o.totals.gstCents, 436);
  assert.equal(o.totals.exGstCents, 4800 - 436);
});
test("dine-in order needs a real table and marks it ordering", () => {
  const s = fresh(); const waiter = actor(s, "waiter");
  assert.throws(() => orders.create(s, waiter, { type: "dine_in", lines: [{ menuItemId: "MNU-8", qty: 1 }] }),
    (e) => e.status === 400);
  const o = orders.create(s, waiter, { type: "dine_in", tableId: "TBL-4", lines: [{ menuItemId: "MNU-8", qty: 1 }] });
  assert.equal(o.tableId, "TBL-4");
  assert.equal(s.find("tables", "TBL-4").status, "ordering");
});
test("ordering an 86'd item is a conflict", () => {
  const s = fresh();
  assert.throws(() => takeaway(s, [{ menuItemId: "MNU-9", qty: 1 }]), (e) => e.status === 409);
});
test("lines snapshot price and allergens at order time", () => {
  const s = fresh();
  const o = takeaway(s, [{ menuItemId: "MNU-4", qty: 1 }]);
  s.find("menuItems", "MNU-4").priceCents = 9900; // later menu edit
  assert.equal(orders.get(s, o.id).lines[0].unitPriceCents, 2900);
  assert.deepEqual(o.lines[0].allergens, ["gluten", "dairy", "egg"]);
});
test("add and remove lines only while open; last line cannot be removed", () => {
  const s = fresh(); const waiter = actor(s, "waiter");
  const o = takeaway(s, [{ menuItemId: "MNU-8", qty: 1 }]);
  assert.throws(() => orders.removeLine(s, waiter, o.id, 0), (e) => e.status === 400);
  orders.addLine(s, waiter, o.id, { menuItemId: "MNU-12", qty: 2 });
  const after = orders.removeLine(s, waiter, o.id, 1);
  assert.equal(after.lines.length, 1);
});
test("percent and fixed discounts reduce the payable total and GST", () => {
  const s = fresh(); const mgr = actor(s, "manager");
  const o = takeaway(s, [{ menuItemId: "MNU-5", qty: 1 }]); // A$38.00
  const discounted = orders.setDiscount(s, mgr, o.id, { type: "percent", value: 10 });
  assert.equal(discounted.totals.discountCents, 380);
  assert.equal(discounted.totals.totalCents, 3420);
  assert.equal(discounted.totals.gstCents, gstComponent(3420));
  const fixed = orders.setDiscount(s, mgr, o.id, { type: "fixed", value: 500 });
  assert.equal(fixed.totals.totalCents, 3300);
});
test("discounts over 20% need a manager or admin", () => {
  const s = fresh();
  const o = takeaway(s, [{ menuItemId: "MNU-5", qty: 1 }]);
  assert.throws(() => orders.setDiscount(s, actor(s, "waiter"), o.id, { type: "percent", value: 50 }),
    (e) => e.status === 403);
  assert.ok(orders.setDiscount(s, actor(s, "manager"), o.id, { type: "percent", value: 50 }));
});
test("firing an order deducts ingredients and queues a kitchen ticket", () => {
  const s = fresh(); const waiter = actor(s, "waiter");
  const pattiesBefore = s.find("ingredients", "ING-3").stockQty;
  const o = takeaway(s, [{ menuItemId: "MNU-4", qty: 2 }]); // 2 burgers
  orders.transition(s, waiter, o.id, { status: "sent_to_kitchen" });
  assert.equal(s.find("ingredients", "ING-3").stockQty, pattiesBefore - 2);
  const ticket = s.tickets.find((t) => t.orderId === o.id);
  assert.ok(ticket);
  assert.equal(ticket.status, "queued");
  assert.equal(ticket.tableLabel, "Takeaway");
});
test("firing fails cleanly when stock is short — order stays open", () => {
  const s = fresh(); const waiter = actor(s, "waiter");
  s.find("ingredients", "ING-4").stockQty = 1; // one barramundi left
  const o = takeaway(s, [{ menuItemId: "MNU-5", qty: 3 }]);
  assert.throws(() => orders.transition(s, waiter, o.id, { status: "sent_to_kitchen" }),
    (e) => e.status === 409);
  assert.equal(orders.get(s, o.id).status, "open");
  assert.equal(s.find("ingredients", "ING-4").stockQty, 1);
});
test("cancelling a fired-but-queued order restocks ingredients", () => {
  const s = fresh(); const waiter = actor(s, "waiter");
  const before = s.find("ingredients", "ING-3").stockQty;
  const o = takeaway(s, [{ menuItemId: "MNU-4", qty: 1 }]);
  orders.transition(s, waiter, o.id, { status: "sent_to_kitchen" });
  orders.transition(s, waiter, o.id, { status: "cancelled" });
  assert.equal(s.find("ingredients", "ING-3").stockQty, before);
  assert.equal(s.tickets.find((t) => t.orderId === o.id).status, "cancelled");
});
test("illegal order transitions are conflicts with allowed list", () => {
  const s = fresh();
  const o = takeaway(s, [{ menuItemId: "MNU-8", qty: 1 }]);
  assert.throws(() => orders.transition(s, actor(s, "waiter"), o.id, { status: "paid" }),
    (e) => e.status === 409 && e.details.allowed.includes("sent_to_kitchen"));
});
test("splitEvenly shares always sum to the total", () => {
  assert.deepEqual(splitEvenly(1000, 3), [334, 333, 333]);
  assert.equal(splitEvenly(999, 7).reduce((a, b) => a + b, 0), 999);
});
test("split equal bill across guests", () => {
  const s = fresh();
  const o = takeaway(s, [{ menuItemId: "MNU-4", qty: 1 }, { menuItemId: "MNU-12", qty: 1 }]); // 3450
  const split = orders.splitEqual(s, o.id, { parts: 3 });
  assert.equal(split.shares.reduce((sum, x) => sum + x.amountCents, 0), 3450);
});
test("split by items assigns lines and shares the discount proportionally", () => {
  const s = fresh(); const mgr = actor(s, "manager");
  const o = takeaway(s, [{ menuItemId: "MNU-4", qty: 1 }, { menuItemId: "MNU-8", qty: 1 }]); // 2900+2400
  orders.setDiscount(s, mgr, o.id, { type: "percent", value: 10 }); // payable 4770
  const split = orders.splitByItems(s, o.id, {
    assignments: [
      { label: "Guest A", lineIndexes: [0] },
      { label: "Guest B", lineIndexes: [1] },
    ],
  });
  assert.equal(split.totalCents, 4770);
  assert.equal(split.shares.reduce((sum, x) => sum + x.amountCents, 0), 4770);
  assert.equal(split.shares[0].amountCents, 2610); // 2900/5300 of 4770
});
test("split by items rejects double-assigned or missing lines", () => {
  const s = fresh();
  const o = takeaway(s, [{ menuItemId: "MNU-4", qty: 1 }, { menuItemId: "MNU-8", qty: 1 }]);
  assert.throws(() => orders.splitByItems(s, o.id, {
    assignments: [{ label: "A", lineIndexes: [0, 1] }, { label: "B", lineIndexes: [1] }],
  }), (e) => e.status === 400);
  assert.throws(() => orders.splitByItems(s, o.id, {
    assignments: [{ label: "A", lineIndexes: [0] }],
  }), (e) => e.status === 400);
});
test("partial payments settle the bill exactly; overpayment is rejected", () => {
  const s = fresh(); const waiter = actor(s, "waiter");
  const o = orders.create(s, waiter, { type: "dine_in", tableId: "TBL-4", lines: [{ menuItemId: "MNU-8", qty: 1 }] });
  orders.transition(s, waiter, o.id, { status: "sent_to_kitchen" });
  const ticket = s.tickets.find((t) => t.orderId === o.id);
  const kitchen = require("../src/services/kitchenService");
  kitchen.transition(s, actor(s, "kitchen"), ticket.id, { status: "preparing" });
  kitchen.transition(s, actor(s, "kitchen"), ticket.id, { status: "ready" });
  kitchen.transition(s, actor(s, "kitchen"), ticket.id, { status: "served" });
  assert.equal(orders.get(s, o.id).status, "served");
  assert.throws(() => orders.pay(s, waiter, o.id, { method: "card", amountCents: 99999 }),
    (e) => e.status === 400);
  const part = orders.pay(s, waiter, o.id, { method: "card", amountCents: 1200 });
  assert.equal(part.totals.balanceCents, 1200);
  assert.equal(part.status, "served");
  const done = orders.pay(s, waiter, o.id, { method: "cash", amountCents: 1200 });
  assert.equal(done.status, "paid");
  assert.equal(done.totals.balanceCents, 0);
});
test("payment before the order is served is a conflict", () => {
  const s = fresh();
  const o = takeaway(s, [{ menuItemId: "MNU-8", qty: 1 }]);
  assert.throws(() => orders.pay(s, actor(s, "waiter"), o.id, { method: "card", amountCents: 2400 }),
    (e) => e.status === 409);
});
