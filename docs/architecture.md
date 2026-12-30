# Architecture

![Architecture diagram](../assets/architecture.svg)

## Layers

```
frontend/ (React + TypeScript + Vite)
        │  fetch /api (Vite proxy in dev)
src/routes/router.js        route table: method, pattern, permission, handler
src/middleware/             body parsing (JSON/CSV, 1 MB cap), session auth + RBAC, error shape
src/controllers/            thin HTTP adapters — status codes only, no domain rules
src/services/               all domain rules (see below)
src/store/                  MemoryStore + synthetic seed; db/ mirrors it in PostgreSQL
src/models/constants.js     vocabularies: roles/permissions, lifecycles, allergens, stations
src/utils/                  money (cents/GST), CSV, validation, scrypt auth, time, pagination
```

The API uses only `node:http` and `node:crypto` — **zero runtime
dependencies** — so `npm test` and `npm start` work with no install step.
The store interface is deliberately small (`store.<collection>` arrays plus
`store.find`), so swapping the in-memory store for PostgreSQL (schema in
`db/`) is a store-layer change, not a service rewrite.

## Domain rules worth noting

- **Reservations** — overlap is half-open `[start, end)`, so back-to-back
  sittings on one table are legal. Auto-assignment picks the smallest table
  that fits the party and is free for the whole sitting; if none fits, the
  party is waitlisted (unless `allowWaitlist: false`). Cancelling,
  no-showing or completing a booking promotes waitlisted parties oldest-first;
  a party that still does not fit does not block smaller parties behind it.
  The PostgreSQL schema shows the same rule as a GiST exclusion constraint.
- **Money** — integer AUD cents everywhere; menu prices are GST-inclusive as
  Australian consumer pricing requires. The GST component of a payable total
  is `total / 11` (10% GST). Discounts reduce the payable total first, then
  GST is taken from what is actually paid. Split-bill shares always sum
  exactly to the total (leftover cents go to the first shares; by-items
  splits share any discount proportionally with residue on the last guest).
- **Orders** — guarded state machine
  `open → sent_to_kitchen → preparing → ready → served → billed → paid`
  (cancel from `open`/`sent_to_kitchen`). Firing an order deducts recipe
  ingredients **all-or-nothing** and queues a kitchen ticket; cancelling a
  fired-but-queued order restocks. Lines snapshot name/price/allergens so
  menu edits never rewrite history. Discounts over 20% require manager/admin.
- **Kitchen** — ticket due time = queued time + longest prep time (stations
  cook in parallel). Queue order is rush → high → normal, oldest first. A
  ticket breaches SLA when unfinished 5 minutes past its due time. Ticket
  progress mirrors onto the order status.
- **Inventory-lite** — per-ingredient stock with low thresholds; deductions
  that cross a threshold raise alerts. Manual adjustments need a reason and
  can never take stock negative.
- **Auth/RBAC** — scrypt-hashed passwords (`node:crypto`), opaque session
  tokens stored only as SHA-256 hashes, 8-hour expiry. Permissions are
  per-role sets rather than a hierarchy because kitchen and front-of-house
  are parallel specialisations (kitchen can fire tickets but cannot take
  payments; hosts run bookings but cannot edit the menu).
- **CSV import** — valid menu rows import; invalid rows are quarantined with
  line number and every failure reason instead of rejecting the file.
- **Audit** — every mutation records actor, role, action and time.

## Data

All data is synthetic and labelled sample data for a fictional Melbourne
restaurant, "Wattle & Vine (sample)". Seed dates anchor to "today" so the
dashboard and floor plan always show a plausible service day.
