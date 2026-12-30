"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { createApp } = require("../src/app");

async function withServer(fn) {
  const { server, store } = createApp();
  await new Promise((r) => server.listen(0, r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try { await fn(base, store); } finally { server.close(); }
}
async function login(base, email, password) {
  const res = await fetch(`${base}/api/auth/login`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  return { res, body: await res.json() };
}
const H = (token) => ({ "Content-Type": "application/json", Authorization: `Bearer ${token}` });

test("health endpoint is public", async () => withServer(async (base) => {
  const res = await fetch(`${base}/health`);
  assert.equal(res.status, 200);
  assert.equal((await res.json()).status, "ok");
}));
test("protected route without a token returns 401", async () => withServer(async (base) => {
  const res = await fetch(`${base}/api/tables`);
  assert.equal(res.status, 401);
}));
test("viewer cannot create tables or orders (403), waiter can order", async () => withServer(async (base) => {
  const viewer = await login(base, "viewer@example.com.au", "Viewer123!");
  let res = await fetch(`${base}/api/tables`, {
    method: "POST", headers: H(viewer.body.token),
    body: JSON.stringify({ label: "TX", zone: "bar", capacity: 2 }),
  });
  assert.equal(res.status, 403);
  const waiter = await login(base, "waiter@example.com.au", "Waiter123!");
  res = await fetch(`${base}/api/orders`, {
    method: "POST", headers: H(waiter.body.token),
    body: JSON.stringify({ type: "takeaway", lines: [{ menuItemId: "MNU-8", qty: 1 }] }),
  });
  assert.equal(res.status, 201);
  const order = await res.json();
  assert.equal(order.totals.totalCents, 2400);
  assert.equal(order.totals.gstCents, 218);
}));
test("kitchen role can move tickets but cannot pay (403)", async () => withServer(async (base) => {
  const kitchen = await login(base, "kitchen@example.com.au", "Kitchen123!");
  let res = await fetch(`${base}/api/kitchen/tickets/TKT-1/transition`, {
    method: "POST", headers: H(kitchen.body.token), body: JSON.stringify({ status: "preparing" }),
  });
  assert.equal(res.status, 200);
  res = await fetch(`${base}/api/orders/ORD-3/pay`, {
    method: "POST", headers: H(kitchen.body.token),
    body: JSON.stringify({ method: "card", amountCents: 9600 }),
  });
  assert.equal(res.status, 403);
}));
test("full service flow over HTTP: reserve, order, fire, serve, split, pay", async () => withServer(async (base) => {
  const host = await login(base, "host@example.com.au", "Host123!");
  const waiter = await login(base, "waiter@example.com.au", "Waiter123!");
  const kitchen = await login(base, "kitchen@example.com.au", "Kitchen123!");
  const when = new Date(Date.now() + 2 * 86400000).toISOString();
  let res = await fetch(`${base}/api/reservations`, {
    method: "POST", headers: H(host.body.token),
    body: JSON.stringify({ guestName: "HTTP Party (sample)", partySize: 2, startsAt: when }),
  });
  assert.equal(res.status, 201);
  const reservation = await res.json();
  assert.equal(reservation.status, "confirmed");

  res = await fetch(`${base}/api/orders`, {
    method: "POST", headers: H(waiter.body.token),
    body: JSON.stringify({
      type: "dine_in", tableId: reservation.tableId,
      lines: [{ menuItemId: "MNU-4", qty: 1 }, { menuItemId: "MNU-8", qty: 1 }],
    }),
  });
  const order = await res.json();
  assert.equal(res.status, 201);

  res = await fetch(`${base}/api/orders/${order.id}/transition`, {
    method: "POST", headers: H(waiter.body.token), body: JSON.stringify({ status: "sent_to_kitchen" }),
  });
  assert.equal(res.status, 200);

  res = await fetch(`${base}/api/kitchen/queue`, { headers: H(kitchen.body.token) });
  const queue = (await res.json()).data;
  const ticket = queue.find((t) => t.orderId === order.id);
  assert.ok(ticket);
  for (const status of ["preparing", "ready", "served"]) {
    res = await fetch(`${base}/api/kitchen/tickets/${ticket.id}/transition`, {
      method: "POST", headers: H(kitchen.body.token), body: JSON.stringify({ status }),
    });
    assert.equal(res.status, 200);
  }

  res = await fetch(`${base}/api/orders/${order.id}/split/equal`, {
    method: "POST", headers: H(waiter.body.token), body: JSON.stringify({ parts: 2 }),
  });
  const split = await res.json();
  assert.equal(split.shares.reduce((s, x) => s + x.amountCents, 0), 5300);

  res = await fetch(`${base}/api/orders/${order.id}/pay`, {
    method: "POST", headers: H(waiter.body.token),
    body: JSON.stringify({ method: "card", amountCents: 5300 }),
  });
  assert.equal((await res.json()).status, "paid");
}));
test("dashboard and menu allergen filter over HTTP", async () => withServer(async (base) => {
  const mgr = await login(base, "manager@example.com.au", "Manager123!");
  let res = await fetch(`${base}/api/reports/dashboard`, { headers: H(mgr.body.token) });
  const dash = await res.json();
  assert.equal(res.status, 200);
  assert.equal(dash.currency, "AUD");
  assert.ok(dash.revenueCents > 0);
  res = await fetch(`${base}/api/menu/items?excludeAllergen=gluten`, { headers: H(mgr.body.token) });
  const items = (await res.json()).data;
  assert.ok(items.every((i) => !i.allergens.includes("gluten")));
}));
test("CSV import endpoint quarantines bad rows", async () => withServer(async (base) => {
  const mgr = await login(base, "manager@example.com.au", "Manager123!");
  const csv = "name,category,price\nHTTP soup (sample),Starters,13.50\nBroken,Mains,xyz";
  const res = await fetch(`${base}/api/import/menu`, {
    method: "POST",
    headers: { "Content-Type": "text/csv", Authorization: `Bearer ${mgr.body.token}` },
    body: csv,
  });
  const r = await res.json();
  assert.equal(r.importedCount, 1);
  assert.equal(r.quarantinedCount, 1);
}));
test("unknown route returns 404 JSON; bad JSON returns 400", async () => withServer(async (base) => {
  const mgr = await login(base, "manager@example.com.au", "Manager123!");
  let res = await fetch(`${base}/api/nope`, { headers: H(mgr.body.token) });
  assert.equal(res.status, 404);
  assert.equal((await res.json()).error.code, "NOT_FOUND");
  res = await fetch(`${base}/api/orders`, {
    method: "POST", headers: H(mgr.body.token), body: "{not json",
  });
  assert.equal(res.status, 400);
}));
test("pagination shape on list endpoints", async () => withServer(async (base) => {
  const mgr = await login(base, "manager@example.com.au", "Manager123!");
  const res = await fetch(`${base}/api/menu/items?page=1&pageSize=5`, { headers: H(mgr.body.token) });
  const page = await res.json();
  assert.equal(page.data.length, 5);
  assert.equal(page.pagination.total, 14);
}));
