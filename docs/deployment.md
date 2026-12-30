# Deployment

> Honest scope: this is a portfolio demo. The API runs locally with no
> install; the Docker/PostgreSQL/CI definitions are provided and reviewed
> but were **not executed** in the environment where this project was built.

## Local (API only)

```bash
npm test     # node:test suite, no install needed
npm start    # API on http://localhost:3000 (PORT env to change)
```

## Local (frontend)

```bash
cd frontend
npm install
npm run dev  # Vite on http://localhost:5173, proxies /api to :3000
npm run build
```

## Docker Compose (API + PostgreSQL)

```bash
docker compose up --build
```

This builds the API image (`Dockerfile`, Node 20 Alpine, non-root) and starts
PostgreSQL 16 with `db/schema.sql`, the indexes/views migration and
`db/seed.sql` applied on first boot. Note the demo API still serves from its
seeded in-memory store; the database is there to inspect/apply the schema
design. Wiring the store layer to PostgreSQL is the main production step.

## Environment

See `.env.example`: `PORT`, `AUTH_SECRET` (change outside local demos),
`DATABASE_URL` (Compose/tooling). Never commit a real `.env`.

## CI

`.github/workflows/ci.yml` runs the API test suite and a frontend
typecheck/build on push/PR once the repository is on GitHub. It has not run
yet in this local build.

## Before any real deployment

- Persist to PostgreSQL (schema provided) and move sessions there too.
- Serve over HTTPS, set a real `AUTH_SECRET`, rotate demo accounts away.
- Add rate limiting on login, structured logging, and backups.
- Payment is recorded, not processed — integrate a real gateway (e.g.
  Stripe) rather than handling card data.
- Allergen flags are a labelling aid; a real venue must verify recipes and
  cross-contact procedures with its kitchen.
