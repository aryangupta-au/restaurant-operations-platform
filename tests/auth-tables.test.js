"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { fresh, actor } = require("./helpers");
const auth = require("../src/services/authService");
const tables = require("../src/services/tableService");
const { hashPassword, verifyPassword } = require("../src/utils/auth");
const { hasPermission } = require("../src/models/constants");

test("login succeeds with seeded manager credentials and returns a token", () => {
  const s = fresh();
  const r = auth.login(s, { email: "manager@example.com.au", password: "Manager123!" });
  assert.ok(r.token.length >= 32);
  assert.equal(r.user.role, "manager");
  assert.equal(r.user.passwordHash, undefined);
});
test("login rejects a wrong password with 401", () => {
  const s = fresh();
  assert.throws(() => auth.login(s, { email: "manager@example.com.au", password: "nope-nope" }),
    (e) => e.status === 401);
});
test("login rejects an unknown email with the same 401 (no enumeration)", () => {
  const s = fresh();
  assert.throws(() => auth.login(s, { email: "ghost@example.com.au", password: "Manager123!" }),
    (e) => e.status === 401 && /Invalid email or password/.test(e.message));
});
test("session token authenticates, logout revokes it", () => {
  const s = fresh();
  const { token } = auth.login(s, { email: "waiter@example.com.au", password: "Waiter123!" });
  assert.equal(auth.authenticate(s, token).role, "waiter");
  auth.logout(s, token, actor(s, "waiter"));
  assert.throws(() => auth.authenticate(s, token), (e) => e.status === 401);
});
test("scrypt hashes verify and never equal the plain password", () => {
  const h = hashPassword("Secret123!");
  assert.ok(h.startsWith("scrypt:"));
  assert.ok(!h.includes("Secret123!"));
  assert.equal(verifyPassword("Secret123!", h), true);
  assert.equal(verifyPassword("Secret124!", h), false);
});
test("RBAC: kitchen can fire tickets but cannot take payments; host cannot edit menu", () => {
  assert.equal(hasPermission("kitchen", "kitchen:write"), true);
  assert.equal(hasPermission("kitchen", "orders:pay"), false);
  assert.equal(hasPermission("host", "reservations:write"), true);
  assert.equal(hasPermission("host", "menu:write"), false);
  assert.equal(hasPermission("admin", "anything:at-all"), true);
  assert.equal(hasPermission("viewer", "orders:write"), false);
});
test("table lifecycle allows legal moves and rejects illegal jumps", () => {
  const s = fresh(); const mgr = actor(s, "manager");
  const t = tables.create(s, mgr, { label: "T99", zone: "dining", capacity: 4 });
  assert.equal(t.status, "available");
  assert.equal(tables.transition(s, mgr, t.id, { status: "seated" }).status, "seated");
  assert.throws(() => tables.transition(s, mgr, t.id, { status: "cleaning" }),
    (e) => e.status === 409 && e.details.allowed.includes("ordering"));
});
test("duplicate table label is a conflict", () => {
  const s = fresh();
  assert.throws(() => tables.create(s, actor(s, "manager"), { label: "t1", zone: "bar", capacity: 2 }),
    (e) => e.status === 409);
});
test("table capacity must be a positive integer", () => {
  const s = fresh();
  assert.throws(() => tables.create(s, actor(s, "manager"), { label: "TX", zone: "bar", capacity: 0 }),
    (e) => e.status === 400);
});
test("floor summary counts statuses and occupied seats", () => {
  const s = fresh();
  const f = tables.floorSummary(s);
  assert.equal(f.tables, 10);
  assert.equal(f.byStatus.out_of_service, 1);
  assert.equal(f.seatsOccupied, 6); // T1 (2) seated + T3 (4) ordering
  assert.ok(f.seatsTotal > f.seatsOccupied);
});
test("list tables filters by zone and minimum capacity", () => {
  const s = fresh();
  assert.ok(tables.list(s, { zone: "alfresco" }).every((t) => t.zone === "alfresco"));
  assert.ok(tables.list(s, { minCapacity: 6 }).every((t) => t.capacity >= 6));
});
