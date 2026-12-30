"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { fresh, actor, at } = require("./helpers");
const res = require("../src/services/reservationService");

test("auto-assign picks the smallest table that fits the party", () => {
  const s = fresh();
  const r = res.create(s, actor(s, "host"), { guestName: "Test Party", partySize: 2, startsAt: at(19) });
  assert.equal(r.status, "confirmed");
  assert.equal(s.find("tables", r.tableId).capacity, 2);
});
test("a party of 8 is not squeezed onto a small table", () => {
  const s = fresh();
  const r = res.create(s, actor(s, "host"), { guestName: "Big Party", partySize: 8, startsAt: at(19) });
  assert.ok(s.find("tables", r.tableId).capacity >= 8);
});
test("overlapping booking on the same table conflicts when waitlist is off", () => {
  const s = fresh(); const host = actor(s, "host");
  res.create(s, host, { guestName: "First", partySize: 2, startsAt: at(19), tableId: "TBL-2" });
  assert.throws(
    () => res.create(s, host, { guestName: "Clash", partySize: 2, startsAt: at(19, 30), tableId: "TBL-2", allowWaitlist: false }),
    (e) => e.status === 409);
});
test("back-to-back bookings on one table do not conflict", () => {
  const s = fresh(); const host = actor(s, "host");
  res.create(s, host, { guestName: "Early", partySize: 2, startsAt: at(18), durationMinutes: 90, tableId: "TBL-2" });
  const r = res.create(s, host, { guestName: "Late", partySize: 2, startsAt: at(19, 30), tableId: "TBL-2" });
  assert.equal(r.status, "confirmed");
});
test("when every fitting table is taken the party is waitlisted", () => {
  const s = fresh(); const host = actor(s, "host");
  // Only P1 seats 10; book it, then ask for another party of 10.
  res.create(s, host, { guestName: "Ten A", partySize: 10, startsAt: at(19) });
  const r = res.create(s, host, { guestName: "Ten B", partySize: 10, startsAt: at(19) });
  assert.equal(r.status, "waitlisted");
  assert.equal(r.tableId, null);
});
test("cancelling a booking promotes the waitlist into the freed table", () => {
  const s = fresh(); const host = actor(s, "host");
  const a = res.create(s, host, { guestName: "Ten A", partySize: 10, startsAt: at(19) });
  const b = res.create(s, host, { guestName: "Ten B", partySize: 10, startsAt: at(19) });
  assert.equal(b.status, "waitlisted");
  const { promoted } = res.cancel(s, host, a.id);
  // The seeded waitlisted party may also be promoted; ours must be among them.
  assert.ok(promoted.some((p) => p.id === b.id));
  assert.equal(res.get(s, b.id).status, "confirmed");
  assert.equal(res.get(s, b.id).tableId, "TBL-9");
});
test("explicit table that is too small is rejected", () => {
  const s = fresh();
  assert.throws(
    () => res.create(s, actor(s, "host"), { guestName: "Too Big", partySize: 6, startsAt: at(19), tableId: "TBL-1" }),
    (e) => e.status === 400);
});
test("out-of-service tables are never auto-assigned", () => {
  const s = fresh(); const host = actor(s, "host");
  // T8 (8 seats) is out of service; a party of 8 must land on P1 (10).
  const r = res.create(s, host, { guestName: "Eight", partySize: 8, startsAt: at(20) });
  assert.equal(r.tableId, "TBL-9");
});
test("seat then complete moves the table to cleaning", () => {
  const s = fresh(); const host = actor(s, "host");
  const r = res.create(s, host, { guestName: "Diners", partySize: 2, startsAt: at(19), tableId: "TBL-2" });
  res.seat(s, host, r.id);
  assert.equal(s.find("tables", "TBL-2").status, "seated");
  res.complete(s, host, r.id);
  assert.equal(s.find("tables", "TBL-2").status, "cleaning");
});
test("no-show frees the slot and is recorded", () => {
  const s = fresh(); const host = actor(s, "host");
  const r = res.create(s, host, { guestName: "Ghost", partySize: 2, startsAt: at(19), tableId: "TBL-2" });
  const { reservation } = res.noShow(s, host, r.id);
  assert.equal(reservation.status, "no_show");
  const next = res.create(s, host, { guestName: "Real", partySize: 2, startsAt: at(19), tableId: "TBL-2" });
  assert.equal(next.status, "confirmed");
});
test("illegal reservation transitions are conflicts", () => {
  const s = fresh(); const host = actor(s, "host");
  const r = res.create(s, host, { guestName: "Ten A", partySize: 10, startsAt: at(19) });
  const w = res.create(s, host, { guestName: "Ten B", partySize: 10, startsAt: at(19) });
  assert.throws(() => res.seat(s, host, w.id), (e) => e.status === 409); // waitlisted cannot seat
  res.cancel(s, host, r.id);
  assert.throws(() => res.cancel(s, host, r.id), (e) => e.status === 409); // already cancelled
});
test("hasConflict ignores cancelled bookings", () => {
  const s = fresh(); const host = actor(s, "host");
  const r = res.create(s, host, { guestName: "First", partySize: 2, startsAt: at(19), tableId: "TBL-2" });
  assert.equal(res.hasConflict(s, "TBL-2", at(19, 30), 90), true);
  res.cancel(s, host, r.id);
  assert.equal(res.hasConflict(s, "TBL-2", at(19, 30), 90), false);
});
