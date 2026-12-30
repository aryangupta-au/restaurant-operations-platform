-- Migration 002: indexes for the hot paths + reporting views.
CREATE INDEX IF NOT EXISTS idx_reservations_starts ON reservations (starts_at);
CREATE INDEX IF NOT EXISTS idx_reservations_table_status ON reservations (table_id, status);
CREATE INDEX IF NOT EXISTS idx_reservations_waitlist ON reservations (created_at) WHERE status = 'waitlisted';
CREATE INDEX IF NOT EXISTS idx_orders_status_created ON orders (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_order_lines_order ON order_lines (order_id);
CREATE INDEX IF NOT EXISTS idx_payments_paid_at ON payments (paid_at);
CREATE INDEX IF NOT EXISTS idx_tickets_open ON kitchen_tickets (priority, queued_at)
  WHERE status IN ('queued', 'preparing');
CREATE INDEX IF NOT EXISTS idx_shifts_staff_time ON shifts (staff_id, starts_at);
CREATE INDEX IF NOT EXISTS idx_audit_at ON audit_log (at DESC);
CREATE INDEX IF NOT EXISTS idx_menu_items_category ON menu_items (category_id) WHERE available;

-- GST-inclusive order totals: payable total after discount, GST = total/11.
CREATE OR REPLACE VIEW order_totals AS
SELECT
  o.id AS order_id,
  o.type,
  o.status,
  COALESCE(SUM(l.qty * l.unit_price_cents), 0) AS subtotal_cents,
  CASE
    WHEN o.discount_type = 'percent'
      THEN ROUND(COALESCE(SUM(l.qty * l.unit_price_cents), 0) * o.discount_value / 100.0)
    WHEN o.discount_type = 'fixed'
      THEN LEAST(o.discount_value, COALESCE(SUM(l.qty * l.unit_price_cents), 0))
    ELSE 0
  END AS discount_cents,
  COALESCE(SUM(l.qty * l.unit_price_cents), 0)
    - CASE
        WHEN o.discount_type = 'percent'
          THEN ROUND(COALESCE(SUM(l.qty * l.unit_price_cents), 0) * o.discount_value / 100.0)
        WHEN o.discount_type = 'fixed'
          THEN LEAST(o.discount_value, COALESCE(SUM(l.qty * l.unit_price_cents), 0))
        ELSE 0
      END AS total_cents,
  ROUND((COALESCE(SUM(l.qty * l.unit_price_cents), 0)
    - CASE
        WHEN o.discount_type = 'percent'
          THEN ROUND(COALESCE(SUM(l.qty * l.unit_price_cents), 0) * o.discount_value / 100.0)
        WHEN o.discount_type = 'fixed'
          THEN LEAST(o.discount_value, COALESCE(SUM(l.qty * l.unit_price_cents), 0))
        ELSE 0
      END) / 11.0) AS gst_cents
FROM orders o
LEFT JOIN order_lines l ON l.order_id = o.id
GROUP BY o.id, o.type, o.status, o.discount_type, o.discount_value;

CREATE OR REPLACE VIEW low_stock AS
SELECT * FROM ingredients WHERE stock_qty <= low_threshold;
