-- Synthetic sample seed for the fictional "Wattle & Vine (sample)".
-- Password hashes are placeholders: the demo API seeds real scrypt hashes
-- from src/store/seedData.js; never seed real credentials this way.
INSERT INTO staff (id, name, email, password_hash, role) VALUES
  ('USR-1', 'Ava Manager (sample)', 'manager@example.com.au', 'scrypt:REPLACE:REPLACE', 'manager'),
  ('USR-3', 'Will Waiter (sample)', 'waiter@example.com.au', 'scrypt:REPLACE:REPLACE', 'waiter'),
  ('USR-4', 'Hana Host (sample)', 'host@example.com.au', 'scrypt:REPLACE:REPLACE', 'host'),
  ('USR-5', 'Kai Kitchen (sample)', 'kitchen@example.com.au', 'scrypt:REPLACE:REPLACE', 'kitchen')
ON CONFLICT (id) DO NOTHING;

INSERT INTO restaurant_tables (id, label, zone, capacity, status) VALUES
  ('TBL-1', 'T1', 'dining', 2, 'seated'),
  ('TBL-2', 'T2', 'dining', 2, 'available'),
  ('TBL-3', 'T3', 'dining', 4, 'ordering'),
  ('TBL-4', 'T4', 'dining', 4, 'available'),
  ('TBL-5', 'T5', 'dining', 6, 'reserved'),
  ('TBL-6', 'T6', 'alfresco', 4, 'available'),
  ('TBL-9', 'P1', 'private', 10, 'available')
ON CONFLICT (id) DO NOTHING;

INSERT INTO menu_categories (id, name, sort_order) VALUES
  ('CAT-1', 'Starters', 1), ('CAT-2', 'Mains', 2), ('CAT-3', 'Pizza', 3),
  ('CAT-4', 'Desserts', 4), ('CAT-5', 'Drinks', 5)
ON CONFLICT (id) DO NOTHING;

INSERT INTO ingredients (id, name, unit, stock_qty, low_threshold) VALUES
  ('ING-3', 'Beef patty (sample)', 'piece', 24, 10),
  ('ING-4', 'Barramundi fillet (sample)', 'piece', 7, 8),
  ('ING-5', 'Pizza dough (sample)', 'base', 30, 10),
  ('ING-6', 'Mozzarella (sample)', 'kg', 6, 2)
ON CONFLICT (id) DO NOTHING;

INSERT INTO menu_items (id, category_id, name, price_cents, allergens, available, prep_minutes, station) VALUES
  ('MNU-4', 'CAT-2', 'Wagyu beef burger (sample)', 2900, ARRAY['gluten','dairy','egg'], TRUE, 18, 'grill'),
  ('MNU-5', 'CAT-2', 'Crispy-skin barramundi (sample)', 3800, ARRAY['fish','dairy'], TRUE, 20, 'grill'),
  ('MNU-8', 'CAT-3', 'Margherita pizza (sample)', 2400, ARRAY['gluten','dairy'], TRUE, 14, 'pizza'),
  ('MNU-9', 'CAT-3', 'Spicy salami pizza (sample)', 2900, ARRAY['gluten','dairy'], FALSE, 14, 'pizza')
ON CONFLICT (id) DO NOTHING;

INSERT INTO recipe_lines (menu_item_id, ingredient_id, qty) VALUES
  ('MNU-4', 'ING-3', 1), ('MNU-5', 'ING-4', 1),
  ('MNU-8', 'ING-5', 1), ('MNU-8', 'ING-6', 1)
ON CONFLICT DO NOTHING;
