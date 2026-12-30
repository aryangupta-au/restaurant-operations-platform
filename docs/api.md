# API reference

Base URL: `http://localhost:3000`. Machine-readable contract:
[openapi.yaml](../openapi.yaml). Sample calls:
[examples/api-requests.http](../examples/api-requests.http).

Conventions:

- JSON in/out; errors are `{ "error": { "code", "message", "details?" } }`.
- Money is integer AUD cents, GST-inclusive. Order responses include a
  `totals` breakdown (`subtotalCents`, `discountCents`, `totalCents`,
  `gstCents`, `exGstCents`, `paidCents`, `balanceCents`).
- List endpoints accept `page`/`pageSize` and return
  `{ data, pagination: { page, pageSize, total, totalPages } }`.
- Auth: `Authorization: Bearer <token>` from `POST /api/auth/login`.
  Each route requires a permission (see `src/models/constants.js`).

## Endpoints (55 routes)

| Area | Endpoints |
|---|---|
| Health/auth | `GET /health`, `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/logout` |
| Tables | `GET /api/tables`, `GET /api/tables/floor`, `POST /api/tables`, `GET /api/tables/:id`, `POST /api/tables/:id/transition` |
| Reservations | `GET/POST /api/reservations`, `POST /api/reservations/promote`, `GET /api/reservations/:id`, `POST …/:id/seat`, `…/complete`, `…/cancel`, `…/no-show` |
| Menu | `GET/POST /api/menu/categories`, `GET/POST /api/menu/items`, `GET/PATCH /api/menu/items/:id` (filters: `categoryId`, `available`, `station`, `search`, `excludeAllergen=gluten,dairy`) |
| Orders | `GET/POST /api/orders`, `GET /api/orders/:id`, `POST …/:id/lines`, `DELETE …/:id/lines/:index`, `POST …/:id/discount`, `…/transition`, `…/pay`, `…/split/equal`, `…/split/items` |
| Kitchen | `GET /api/kitchen/queue`, `GET /api/kitchen/tickets`, `GET /api/kitchen/sla`, `GET /api/kitchen/tickets/:id`, `POST …/:id/transition`, `…/priority` |
| Inventory | `GET /api/inventory`, `GET /api/inventory/low`, `GET /api/inventory/alerts`, `POST /api/inventory`, `POST /api/inventory/adjust` |
| Staff/shifts | `GET/POST /api/staff`, `PATCH /api/staff/:id/active`, `GET/POST /api/shifts`, `POST /api/shifts/:id/transition` |
| Reports/admin | `GET /api/reports/dashboard?date=YYYY-MM-DD`, `GET /api/reports/sales?from&to`, `GET /api/audit`, `GET /api/quarantine`, `POST /api/import/menu` (text/csv) |

## Key request shapes

Create a reservation (auto-assigns smallest fitting table, else waitlists):

```json
{ "guestName": "Sample Guest", "partySize": 4,
  "startsAt": "2026-12-28T08:00:00.000Z", "durationMinutes": 90,
  "allowWaitlist": true }
```

Create an order and fire it:

```json
{ "type": "dine_in", "tableId": "TBL-4",
  "lines": [{ "menuItemId": "MNU-4", "qty": 2, "notes": "One medium-rare" }] }
```
`POST /api/orders/:id/transition` with `{ "status": "sent_to_kitchen", "priority": "rush" }`
deducts recipe stock (409 with `details.shortages` if short) and queues a ticket.

Split a bill by items:

```json
{ "assignments": [
  { "label": "Guest A", "lineIndexes": [0] },
  { "label": "Guest B", "lineIndexes": [1, 2] } ] }
```

Menu CSV import (`Content-Type: text/csv`): header
`name,category,price,allergens,prepMinutes,station` — price in GST-inclusive
dollars, allergens `;`-separated. Response reports imported count and
quarantined rows with reasons; see `examples/menu-import.csv`.
