-- Reporting queries (PostgreSQL). These mirror src/services/reportService.js.
-- $1 = service date. All money is GST-inclusive cents; GST component = total/11.

-- Covers, no-shows and waitlist for a service date
SELECT
  COALESCE(SUM(party_size) FILTER (WHERE status IN ('seated','completed')), 0) AS covers,
  COUNT(*) FILTER (WHERE status = 'no_show')    AS no_shows,
  COUNT(*) FILTER (WHERE status = 'completed')  AS completed,
  COUNT(*) FILTER (WHERE status = 'waitlisted') AS waitlisted,
  ROUND(100.0 * COUNT(*) FILTER (WHERE status = 'no_show')
        / NULLIF(COUNT(*) FILTER (WHERE status IN ('seated','completed','no_show')), 0), 1)
    AS no_show_rate_percent
FROM reservations
WHERE starts_at::date = $1;

-- Revenue, GST and average spend from orders paid on the date
SELECT
  COUNT(DISTINCT t.order_id)              AS paid_orders,
  COALESCE(SUM(t.total_cents), 0)         AS revenue_cents,
  COALESCE(SUM(t.gst_cents), 0)           AS gst_cents,
  COALESCE(SUM(t.total_cents - t.gst_cents), 0) AS ex_gst_cents,
  ROUND(AVG(t.total_cents))               AS average_spend_cents
FROM order_totals t
JOIN orders o ON o.id = t.order_id
WHERE o.status = 'paid'
  AND EXISTS (SELECT 1 FROM payments p
              WHERE p.order_id = o.id AND p.paid_at::date = $1);

-- Table turnover: completed seatings per usable table
SELECT ROUND(
  (SELECT COUNT(*) FROM reservations
    WHERE status = 'completed' AND starts_at::date = $1)::numeric
  / NULLIF((SELECT COUNT(*) FROM restaurant_tables WHERE status <> 'out_of_service'), 0),
  2) AS table_turnover;

-- Kitchen SLA: tickets ready later than due + 5 minutes grace
SELECT
  COUNT(*) AS tickets,
  COUNT(*) FILTER (WHERE ready_at > due_at + INTERVAL '5 minutes') AS breached,
  ROUND(AVG(EXTRACT(EPOCH FROM (ready_at - queued_at)) / 60)
        FILTER (WHERE ready_at IS NOT NULL), 1) AS avg_prep_minutes
FROM kitchen_tickets
WHERE status <> 'cancelled' AND queued_at::date = $1;

-- Top dishes by quantity on paid orders
SELECT l.name_snapshot AS dish, SUM(l.qty) AS qty
FROM order_lines l
JOIN orders o ON o.id = l.order_id
WHERE o.status = 'paid'
GROUP BY l.name_snapshot
ORDER BY qty DESC
LIMIT 10;

-- Low stock needing reorder
SELECT id, name, stock_qty, unit, low_threshold
FROM ingredients
WHERE stock_qty <= low_threshold
ORDER BY name;
