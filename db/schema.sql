-- Restaurant Operations Platform — PostgreSQL schema.
-- Mirrors the in-memory demo store table-for-table. Money is integer cents
-- (AUD, GST-inclusive); timestamps are timestamptz. Not executed against a
-- live database in this portfolio demo (see README honest limits).

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE staff (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  email         CITEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,             -- scrypt:<salt>:<hash>, never plain text
  role          TEXT NOT NULL CHECK (role IN ('admin','manager','waiter','host','kitchen','viewer')),
  active        BOOLEAN NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- CITEXT needs its extension; fall back note for plain installs:
-- CREATE EXTENSION IF NOT EXISTS citext;

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,             -- SHA-256 of the opaque token
  staff_id   TEXT NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE restaurant_tables (
  id       TEXT PRIMARY KEY,
  label    TEXT UNIQUE NOT NULL,
  zone     TEXT NOT NULL CHECK (zone IN ('dining','bar','alfresco','private')),
  capacity INTEGER NOT NULL CHECK (capacity BETWEEN 1 AND 30),
  status   TEXT NOT NULL DEFAULT 'available'
           CHECK (status IN ('available','reserved','seated','ordering','billing','cleaning','out_of_service'))
);

CREATE TABLE reservations (
  id               TEXT PRIMARY KEY,
  guest_name       TEXT NOT NULL,
  contact          TEXT,
  party_size       INTEGER NOT NULL CHECK (party_size BETWEEN 1 AND 30),
  starts_at        TIMESTAMPTZ NOT NULL,
  duration_minutes INTEGER NOT NULL DEFAULT 90 CHECK (duration_minutes BETWEEN 30 AND 360),
  table_id         TEXT REFERENCES restaurant_tables(id),
  status           TEXT NOT NULL DEFAULT 'confirmed'
                   CHECK (status IN ('confirmed','waitlisted','seated','completed','cancelled','no_show')),
  notes            TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- A waitlisted party has no table yet; a confirmed one must.
  CHECK (status <> 'confirmed' OR table_id IS NOT NULL)
);
-- Overlap protection at the database level: two holding reservations for the
-- same table can never overlap in time (half-open range, so back-to-back
-- sittings are allowed). Requires btree_gist.
-- CREATE EXTENSION IF NOT EXISTS btree_gist;
-- ALTER TABLE reservations ADD CONSTRAINT no_table_double_booking
--   EXCLUDE USING gist (
--     table_id WITH =,
--     tstzrange(starts_at, starts_at + duration_minutes * INTERVAL '1 minute') WITH &&
--   ) WHERE (status IN ('confirmed','seated'));

CREATE TABLE menu_categories (
  id         TEXT PRIMARY KEY,
  name       TEXT UNIQUE NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE ingredients (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  unit          TEXT NOT NULL,
  stock_qty     NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (stock_qty >= 0),
  low_threshold NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (low_threshold >= 0)
);

CREATE TABLE menu_items (
  id           TEXT PRIMARY KEY,
  category_id  TEXT NOT NULL REFERENCES menu_categories(id),
  name         TEXT UNIQUE NOT NULL,
  description  TEXT NOT NULL DEFAULT '',
  price_cents  INTEGER NOT NULL CHECK (price_cents > 0),  -- GST-inclusive
  allergens    TEXT[] NOT NULL DEFAULT '{}',
  available    BOOLEAN NOT NULL DEFAULT TRUE,
  prep_minutes INTEGER NOT NULL DEFAULT 15 CHECK (prep_minutes BETWEEN 1 AND 120),
  station      TEXT NOT NULL DEFAULT 'pantry'
               CHECK (station IN ('grill','pantry','fryer','pizza','dessert','bar','coffee'))
);

CREATE TABLE recipe_lines (
  menu_item_id  TEXT NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
  ingredient_id TEXT NOT NULL REFERENCES ingredients(id),
  qty           NUMERIC(10,2) NOT NULL CHECK (qty > 0),
  PRIMARY KEY (menu_item_id, ingredient_id)
);

CREATE TABLE orders (
  id             TEXT PRIMARY KEY,
  type           TEXT NOT NULL CHECK (type IN ('dine_in','takeaway')),
  table_id       TEXT REFERENCES restaurant_tables(id),
  guest_name     TEXT NOT NULL,
  status         TEXT NOT NULL DEFAULT 'open'
                 CHECK (status IN ('open','sent_to_kitchen','preparing','ready','served','billed','paid','cancelled')),
  discount_type  TEXT CHECK (discount_type IN ('percent','fixed')),
  discount_value INTEGER CHECK (discount_value > 0),
  discount_reason TEXT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (type <> 'dine_in' OR table_id IS NOT NULL)
);

CREATE TABLE order_lines (
  id               BIGSERIAL PRIMARY KEY,
  order_id         TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  menu_item_id     TEXT NOT NULL REFERENCES menu_items(id),
  name_snapshot    TEXT NOT NULL,          -- menu edits never rewrite history
  qty              INTEGER NOT NULL CHECK (qty BETWEEN 1 AND 50),
  unit_price_cents INTEGER NOT NULL CHECK (unit_price_cents > 0),
  allergens        TEXT[] NOT NULL DEFAULT '{}',
  notes            TEXT
);

CREATE TABLE payments (
  id           BIGSERIAL PRIMARY KEY,
  order_id     TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  method       TEXT NOT NULL CHECK (method IN ('card','cash','voucher')),
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  paid_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE kitchen_tickets (
  id          TEXT PRIMARY KEY,
  order_id    TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  priority    TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('normal','high','rush')),
  status      TEXT NOT NULL DEFAULT 'queued'
              CHECK (status IN ('queued','preparing','ready','served','cancelled')),
  queued_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  due_at      TIMESTAMPTZ NOT NULL,
  started_at  TIMESTAMPTZ,
  ready_at    TIMESTAMPTZ,
  served_at   TIMESTAMPTZ
);

CREATE TABLE shifts (
  id        TEXT PRIMARY KEY,
  staff_id  TEXT NOT NULL REFERENCES staff(id),
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at   TIMESTAMPTZ NOT NULL,
  role      TEXT NOT NULL,
  status    TEXT NOT NULL DEFAULT 'scheduled'
            CHECK (status IN ('scheduled','confirmed','completed','cancelled')),
  CHECK (ends_at > starts_at),
  CHECK (ends_at - starts_at <= INTERVAL '16 hours')
);

CREATE TABLE audit_log (
  id         TEXT PRIMARY KEY,
  at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  actor_id   TEXT REFERENCES staff(id),
  actor_role TEXT,
  action     TEXT NOT NULL,
  entity     TEXT NOT NULL,
  entity_id  TEXT,
  detail     TEXT
);

CREATE TABLE import_quarantine (
  id      TEXT PRIMARY KEY,
  at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  source  TEXT NOT NULL,
  line    INTEGER NOT NULL,
  raw     JSONB NOT NULL,
  reasons TEXT[] NOT NULL
);

CREATE TABLE low_stock_alerts (
  id            TEXT PRIMARY KEY,
  at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  ingredient_id TEXT NOT NULL REFERENCES ingredients(id),
  message       TEXT NOT NULL
);
