# Testing

```bash
npm test   # node --test — no install, no network, no database needed
```

The suite uses Node's built-in test runner against the real services and,
for `tests/http.test.js`, a real HTTP server on an ephemeral port.

| File | Covers |
|---|---|
| `tests/auth-tables.test.js` | Login/session lifecycle, scrypt hashing, RBAC permission sets, table lifecycle guards, floor summary |
| `tests/reservations.test.js` | Smallest-fit assignment, overlap vs back-to-back, waitlisting, promotion on cancel, seat/complete/no-show flows |
| `tests/menu-inventory.test.js` | Allergen filtering, 86'd items, recipe validation, low-stock flags, all-or-nothing deduction, alerts |
| `tests/orders.test.js` | GST maths (`total/11`), discounts and the >20% manager rule, firing/restocking, split bills (equal and by items), partial payments |
| `tests/kitchen-staff-reports.test.js` | Ticket due times, queue priority order, SLA breach, shift overlap rules, dashboard/sales KPIs against the seed, CSV quarantine, audit trail |
| `tests/http.test.js` | End-to-end HTTP: health, 401/403s, full reserve→order→fire→serve→split→pay flow, CSV import endpoint, pagination, error shapes |

Each test builds a fresh seeded store (`tests/helpers.js`), so tests are
independent and order-free. Seed dates anchor to "today", and reservation
tests book two days out to stay clear of seeded bookings whatever time the
suite runs.

Not covered (honestly): the React/TypeScript frontend is not compiled or
tested in this environment — `frontend/` is source only, with a CI job
defined to typecheck/build it. PostgreSQL SQL and Docker are likewise
defined but not executed here.
