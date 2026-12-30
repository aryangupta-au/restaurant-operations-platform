"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { fresh, actor, at } = require("./helpers");
const kitchen = require("../src/services/kitchenService");
const orders = require("../src/services/orderService");
const staff = require("../src/services/staffService");
const reports = require("../src/services/reportService");
const { importMenuCsv } = require("../src/services/importService");
const { parseCsv } = require("../src/utils/csv");

function firedOrder(s, priority) {
  const o = orders.create(s, actor(s, "waiter"),
    { type: "takeaway", lines: [{ menuItemId: "MNU-8", qty: 1 }] });
  orders.transition(s, actor(s, "waiter"), o.id, { status: "sent_to_kitchen", priority });
  return s.tickets.find((t) => t.orderId === o.id);
}

test("ticket due time is queued time plus the longest prep time", () => {
  const s = fresh();
  const t = firedOrder(s); // margherita prep 14 min
  const diff = (new Date(t.dueAt) - new Date(t.queuedAt)) / 60000;
  assert.equal(diff, 14);
});
test("queue orders rush before high before normal, oldest first within priority", () => {
  const s = fresh();
  const normal = firedOrder(s, "normal");
  const rush = firedOrder(s, "rush");
  const high = firedOrder(s, "high");
  const queue = kitchen.queue(s).filter((t) => [normal.id, rush.id, high.id].includes(t.id));
  assert.deepEqual(queue.map((t) => t.id), [rush.id, high.id, normal.id]);
});
test("ticket lifecycle mirrors onto the order status", () => {
  const s = fresh(); const cook = actor(s, "kitchen");
  const t = firedOrder(s);
  kitchen.transition(s, cook, t.id, { status: "preparing" });
  assert.equal(orders.get(s, t.orderId).status, "preparing");
  kitchen.transition(s, cook, t.id, { status: "ready" });
  assert.equal(orders.get(s, t.orderId).status, "ready");
  assert.throws(() => kitchen.transition(s, cook, t.id, { status: "preparing" }),
    (e) => e.status === 409);
});
test("SLA breach is flagged after due time plus grace", () => {
  const s = fresh();
  const t = firedOrder(s);
  const late = new Date(new Date(t.dueAt).getTime() + 30 * 60000);
  assert.equal(kitchen.decorate(t, late).slaBreached, true);
  assert.equal(kitchen.decorate(t, new Date(t.queuedAt)).slaBreached, false);
  const summary = kitchen.slaSummary(s, late);
  assert.ok(summary.breached >= 1);
});
test("creating staff hashes the password and rejects duplicate emails", () => {
  const s = fresh(); const mgr = actor(s, "manager");
  const u = staff.createStaff(s, mgr,
    { name: "New Waiter (sample)", email: "new@example.com.au", password: "Password123!", role: "waiter" });
  assert.equal(u.passwordHash, undefined);
  assert.throws(() => staff.createStaff(s, mgr,
    { name: "Dup", email: "new@example.com.au", password: "Password123!", role: "waiter" }),
    (e) => e.status === 409);
});
test("overlapping shifts for one staff member conflict; back-to-back is fine", () => {
  const s = fresh(); const mgr = actor(s, "manager");
  staff.createShift(s, mgr, { staffId: "USR-3", startsAt: at(9, 0, 3), endsAt: at(15, 0, 3) });
  assert.throws(() => staff.createShift(s, mgr,
    { staffId: "USR-3", startsAt: at(14, 0, 3), endsAt: at(20, 0, 3) }),
    (e) => e.status === 409);
  const ok = staff.createShift(s, mgr, { staffId: "USR-3", startsAt: at(15, 0, 3), endsAt: at(21, 0, 3) });
  assert.equal(ok.status, "scheduled");
});
test("shift must end after it starts and cannot exceed 16 hours", () => {
  const s = fresh(); const mgr = actor(s, "manager");
  assert.throws(() => staff.createShift(s, mgr,
    { staffId: "USR-3", startsAt: at(15, 0, 3), endsAt: at(9, 0, 3) }), (e) => e.status === 400);
  assert.throws(() => staff.createShift(s, mgr,
    { staffId: "USR-3", startsAt: at(0, 0, 3), endsAt: at(17, 0, 3) }), (e) => e.status === 400);
});
test("shift lifecycle is guarded", () => {
  const s = fresh(); const mgr = actor(s, "manager");
  const shift = staff.createShift(s, mgr, { staffId: "USR-4", startsAt: at(9, 0, 4), endsAt: at(15, 0, 4) });
  assert.throws(() => staff.transitionShift(s, mgr, shift.id, { status: "completed" }),
    (e) => e.status === 409);
  staff.transitionShift(s, mgr, shift.id, { status: "confirmed" });
  assert.equal(staff.transitionShift(s, mgr, shift.id, { status: "completed" }).status, "completed");
});
test("dashboard KPIs match the seeded service day", () => {
  const s = fresh();
  const d = reports.dashboard(s);
  assert.equal(d.covers, 6);              // 2 + 4 completed reservation guests
  assert.equal(d.reservations.noShows, 1);
  assert.equal(d.noShowRatePercent, 33.3); // 1 of 3 decided bookings
  assert.equal(d.paidOrders, 2);
  assert.equal(d.revenueCents, 4900 + 2160);
  assert.equal(d.gstCents + d.exGstCents, d.revenueCents);
  assert.ok(d.lowStock.length >= 2);
});
test("sales summary splits dine-in vs takeaway and ranks dishes", () => {
  const s = fresh();
  const summary = reports.salesSummary(s);
  assert.equal(summary.byType.dine_in.orders, 1);
  assert.equal(summary.byType.takeaway.orders, 1);
  assert.equal(summary.totalRevenueCents, 7060);
  assert.ok(summary.topDishes.length >= 1);
});
test("CSV parser handles quoted commas and CRLF", () => {
  const { records } = parseCsv('name,note\r\n"Soup, tomato","hot"\r\nSalad,fresh');
  assert.equal(records.length, 2);
  assert.equal(records[0].name, "Soup, tomato");
  assert.equal(records[0].__line, 2);
});
test("menu CSV import quarantines bad rows with reasons, imports good ones", () => {
  const s = fresh(); const mgr = actor(s, "manager");
  const csv = [
    "name,category,price,allergens,prepMinutes,station",
    "Pumpkin soup (sample),Starters,16.50,dairy,10,pantry",
    ",Starters,10.00,,10,pantry",
    "Mystery dish (sample),Nowhere,10.00,,10,pantry",
    "Bad price (sample),Mains,abc,,10,grill",
    "Odd allergen (sample),Mains,20.00,kryptonite,10,grill",
  ].join("\n");
  const result = importMenuCsv(s, mgr, csv);
  assert.equal(result.importedCount, 1);
  assert.equal(result.quarantinedCount, 4);
  assert.equal(result.imported[0].priceCents, 1650);
  assert.equal(s.quarantine.length, 4);
  assert.ok(s.quarantine.every((q) => q.reasons.length >= 1 && q.line >= 3));
});
test("menu CSV import rejects a file missing required columns", () => {
  const s = fresh();
  assert.throws(() => importMenuCsv(s, actor(s, "manager"), "name,price\nSoup,10"),
    (e) => e.status === 400);
});
test("audit trail records mutations with actor and role", () => {
  const s = fresh(); const mgr = actor(s, "manager");
  importMenuCsv(s, mgr, "name,category,price\nAudit soup (sample),Starters,12.00");
  const entry = s.auditLog.find((a) => a.action === "import.menu");
  assert.ok(entry);
  assert.equal(entry.actorId, mgr.id);
  assert.equal(entry.actorRole, "manager");
});
