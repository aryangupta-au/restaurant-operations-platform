# Restaurant Operations Platform

![Restaurant Operations Platform](assets/banner.svg)

A company-style operations platform for an Australian restaurant: floor
plan and table lifecycle, reservations with overlap detection and waitlist
promotion, an allergen-flagged menu, dine-in and takeaway orders with
GST-inclusive pricing, discounts and split bills, a kitchen ticket queue
with priority and prep-time SLA, ingredient stock deduction with low-stock
alerts, staff shifts with role-based access, bulk menu CSV import with
quarantine, an audit trail, and service reporting (covers, revenue, table
turnover, no-show rate).

> **Honest scope:** this is a portfolio project by Aryan Gupta. The venue
> ("Wattle & Vine"), menu, guests and figures are synthetic sample data. It
> is not connected to a real restaurant, payment gateway or booking channel,
> and it makes no claims about real-world volumes, clients or performance.

![Operations dashboard mockup](assets/dashboard-mockup.svg)

## Features

- **Floor plan** — zones (dining/bar/alfresco/private), capacities, and a
  guarded table lifecycle (`available → reserved → seated → ordering →
  billing → cleaning`, plus `out_of_service`); illegal jumps are rejected.
- **Reservations & waitlist** — half-open overlap detection (back-to-back
  sittings are fine), smallest-fitting-table auto-assignment, waitlisting
  when nothing fits, and automatic promotion when a booking is cancelled,
  no-shows or completes.
- **Menu** — categories, GST-inclusive prices, allergen flags (gluten,
  dairy, egg, peanut, tree nut, soy, fish, shellfish, sesame, sulphites),
  availability ("86'd" items cannot be ordered), kitchen stations and prep
  times, recipes linked to ingredients, and `excludeAllergen` filtering.
- **Orders** — dine-in/takeaway, line snapshots (later menu edits never
  rewrite history), percent/fixed discounts (over 20% needs a manager),
  **GST breakdown on every total** (GST component = total ÷ 11), split bills
  evenly or by assigned items (shares always sum exactly), partial payments.
- **Kitchen queue** — firing an order deducts recipe stock all-or-nothing
  and queues a ticket due at queued time + longest prep time; rush/high/
  normal priority ordering, SLA breach flagging, status mirrored to the order.
- **Inventory-lite** — ingredient stock, low-stock thresholds and alerts,
  reason-required adjustments, restock when a queued order is cancelled.
- **Staff & RBAC** — scrypt-hashed passwords, opaque session tokens (stored
  hashed), per-role permission sets (kitchen can fire tickets but not take
  payments; hosts run bookings but cannot edit the menu), shifts with
  overlap and 16-hour guards.
- **CSV import with quarantine** — valid menu rows import; invalid rows are
  stored with line number and reasons instead of failing the file.
- **Reporting** — dashboard KPIs for a service date (covers, revenue and GST,
  average spend, table turnover, no-show rate, kitchen SLA, low stock) and a
  sales summary by order type with top dishes.
- **Audit trail, pagination, filtering** and a consistent JSON error shape.

## Architecture

![Architecture diagram](assets/architecture.svg)

Layered design: routes → controllers → services (domain rules) → store.
The runnable demo uses an in-memory store seeded with synthetic data so it
needs **zero external dependencies**; `db/schema.sql` contains the PostgreSQL
schema (constraints, indexes, views, a GiST double-booking guard) with the
same shapes, plus migrations, seed data and reporting queries. The React +
TypeScript operations console lives in `frontend/`.
See [docs/architecture.md](docs/architecture.md).

## Tech stack

| Layer | Technology |
|---|---|
| API | Node.js (`node:http`, `node:crypto`), no runtime dependencies |
| Frontend | React + TypeScript + Vite (source in `frontend/`) |
| Database design | PostgreSQL schema, migrations, seed, reporting SQL (`db/`) |
| Contract | OpenAPI 3 (`openapi.yaml`, 55 routes) |
| Ops | Dockerfile, docker-compose (API + PostgreSQL), GitHub Actions CI |
| Tests | `node:test` — 75 tests, no install needed |

## Setup

```bash
npm test     # run the test suite (no install needed)
npm start    # API on http://localhost:3000
```

Demo sign-ins (synthetic accounts):

| Role | Email | Password |
|---|---|---|
| admin | admin@example.com.au | Admin123! |
| manager | manager@example.com.au | Manager123! |
| waiter | waiter@example.com.au | Waiter123! |
| host | host@example.com.au | Host123! |
| kitchen | kitchen@example.com.au | Kitchen123! |
| viewer | viewer@example.com.au | Viewer123! |

```bash
curl -s localhost:3000/health
TOKEN=$(curl -s -X POST localhost:3000/api/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"manager@example.com.au","password":"Manager123!"}' \
  | node -pe "JSON.parse(require('fs').readFileSync(0)).token")
curl -s localhost:3000/api/reports/dashboard -H "Authorization: Bearer $TOKEN"
curl -s "localhost:3000/api/menu/items?excludeAllergen=gluten" -H "Authorization: Bearer $TOKEN"
```

Frontend: `cd frontend && npm install && npm run dev` (Vite proxies `/api`).
Docker: `docker compose up --build`.

## API overview

Auth, tables/floor, reservations (seat/complete/cancel/no-show/promote),
menu categories/items, orders (lines, discount, transition, pay, split),
kitchen queue/tickets/SLA, inventory and alerts, staff/shifts, reports,
audit, quarantine and CSV import. Full table in [docs/api.md](docs/api.md);
machine-readable contract in [openapi.yaml](openapi.yaml); sample calls in
[examples/api-requests.http](examples/api-requests.http).

## Testing

`npm test` runs 75 `node:test` tests covering auth/RBAC, the table lifecycle,
reservation overlap and waitlist promotion, allergen filtering, GST maths,
discounts and split bills, stock deduction/restock, kitchen priority and
SLA, shift overlaps, CSV quarantine, reporting maths and the HTTP layer end
to end (reserve → order → fire → serve → split → pay). See
[docs/testing.md](docs/testing.md).

## Sample data

Seeded tables, menu, ingredients, guests and staff are invented sample data
(marked "(sample)" / `example.com.au`), anchored to "today" so the dashboard
always shows a plausible service day. The dashboard image shows illustrative
figures from that seed, not live trading data.

## Honest limits

- Portfolio demo, not production software; all data is synthetic.
- The frontend TypeScript is **source only** — it was not compiled or run in
  the environment where this project was built (a CI job is defined to
  typecheck/build it).
- PostgreSQL and Docker definitions are provided and reviewed but **not
  executed** here; the API serves from the seeded in-memory store, so data
  resets on restart.
- Payments are recorded, not processed — no card handling or gateway.
- Allergen flags are a labelling aid only and do not replace confirming
  with the guest and kitchen.

## What I learned

- Modelling a reservation as a half-open time interval is what makes
  back-to-back sittings work without special cases, and the same rule maps
  cleanly to a PostgreSQL GiST exclusion constraint.
- Money in integer cents with GST taken as `total / 11` of the *payable*
  total keeps discounts, splits and partial payments exact — float dollars
  would drift by a cent in exactly the places guests notice.
- All-or-nothing stock deduction on firing an order prevents the kitchen
  starting a dish it cannot finish, and makes cancellation restocking simple.
- Permission sets beat role hierarchies when teams are parallel
  specialisations: kitchen and front-of-house each need powers the other
  must not have.
- Quarantining bad CSV rows with reasons is far more usable for a venue
  manager than rejecting a whole menu upload over one typo.

## Licence

MIT — see [LICENSE](LICENSE).
