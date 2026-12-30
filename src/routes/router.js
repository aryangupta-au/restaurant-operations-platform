"use strict";
const { notFound } = require("../utils/errors");
const { requirePermission } = require("../middleware/authMiddleware");
const c = {
  auth: require("../controllers/authController"),
  tables: require("../controllers/tableController"),
  reservations: require("../controllers/reservationController"),
  menu: require("../controllers/menuController"),
  orders: require("../controllers/orderController"),
  kitchen: require("../controllers/kitchenController"),
  inventory: require("../controllers/inventoryController"),
  staff: require("../controllers/staffController"),
  reports: require("../controllers/reportController"),
  admin: require("../controllers/adminController"),
};
// [method, pattern, permission|null(public), handler]
// Permission null = public; "" = any signed-in user.
const routes = [
  ["GET", "/health", null, () => ({ status: 200, body: { status: "ok", service: "restaurant-operations-platform" } })],
  ["POST", "/api/auth/login", null, c.auth.login],
  ["GET", "/api/auth/me", "", c.auth.me],
  ["POST", "/api/auth/logout", "", c.auth.logout],

  ["GET", "/api/tables", "tables:read", c.tables.list],
  ["GET", "/api/tables/floor", "tables:read", c.tables.floor],
  ["POST", "/api/tables", "tables:write", c.tables.create],
  ["GET", "/api/tables/:id", "tables:read", c.tables.get],
  ["POST", "/api/tables/:id/transition", "tables:write", c.tables.transition],

  ["GET", "/api/reservations", "reservations:read", c.reservations.list],
  ["POST", "/api/reservations", "reservations:write", c.reservations.create],
  ["POST", "/api/reservations/promote", "reservations:write", c.reservations.promote],
  ["GET", "/api/reservations/:id", "reservations:read", c.reservations.get],
  ["POST", "/api/reservations/:id/seat", "reservations:write", c.reservations.seat],
  ["POST", "/api/reservations/:id/complete", "reservations:write", c.reservations.complete],
  ["POST", "/api/reservations/:id/cancel", "reservations:write", c.reservations.cancel],
  ["POST", "/api/reservations/:id/no-show", "reservations:write", c.reservations.noShow],

  ["GET", "/api/menu/categories", "menu:read", c.menu.categories],
  ["POST", "/api/menu/categories", "menu:write", c.menu.createCategory],
  ["GET", "/api/menu/items", "menu:read", c.menu.list],
  ["POST", "/api/menu/items", "menu:write", c.menu.create],
  ["GET", "/api/menu/items/:id", "menu:read", c.menu.get],
  ["PATCH", "/api/menu/items/:id", "menu:write", c.menu.update],

  ["GET", "/api/orders", "orders:read", c.orders.list],
  ["POST", "/api/orders", "orders:write", c.orders.create],
  ["GET", "/api/orders/:id", "orders:read", c.orders.get],
  ["POST", "/api/orders/:id/lines", "orders:write", c.orders.addLine],
  ["DELETE", "/api/orders/:id/lines/:index", "orders:write", c.orders.removeLine],
  ["POST", "/api/orders/:id/discount", "orders:write", c.orders.discount],
  ["POST", "/api/orders/:id/transition", "orders:write", c.orders.transition],
  ["POST", "/api/orders/:id/pay", "orders:pay", c.orders.pay],
  ["POST", "/api/orders/:id/split/equal", "orders:read", c.orders.splitEqual],
  ["POST", "/api/orders/:id/split/items", "orders:read", c.orders.splitByItems],

  ["GET", "/api/kitchen/queue", "kitchen:read", c.kitchen.queue],
  ["GET", "/api/kitchen/tickets", "kitchen:read", c.kitchen.list],
  ["GET", "/api/kitchen/sla", "kitchen:read", c.kitchen.sla],
  ["GET", "/api/kitchen/tickets/:id", "kitchen:read", c.kitchen.get],
  ["POST", "/api/kitchen/tickets/:id/transition", "kitchen:write", c.kitchen.transition],
  ["POST", "/api/kitchen/tickets/:id/priority", "kitchen:write", c.kitchen.priority],

  ["GET", "/api/inventory", "inventory:read", c.inventory.list],
  ["GET", "/api/inventory/low", "inventory:read", c.inventory.low],
  ["GET", "/api/inventory/alerts", "inventory:read", c.inventory.alerts],
  ["POST", "/api/inventory", "inventory:write", c.inventory.create],
  ["POST", "/api/inventory/adjust", "inventory:write", c.inventory.adjust],

  ["GET", "/api/staff", "staff:read", c.staff.listStaff],
  ["POST", "/api/staff", "staff:write", c.staff.createStaff],
  ["PATCH", "/api/staff/:id/active", "staff:write", c.staff.setActive],
  ["GET", "/api/shifts", "staff:read", c.staff.listShifts],
  ["POST", "/api/shifts", "staff:write", c.staff.createShift],
  ["POST", "/api/shifts/:id/transition", "staff:write", c.staff.transitionShift],

  ["GET", "/api/reports/dashboard", "reports:read", c.reports.dashboard],
  ["GET", "/api/reports/sales", "reports:read", c.reports.sales],
  ["GET", "/api/audit", "audit:read", c.admin.audit],
  ["GET", "/api/quarantine", "audit:read", c.admin.quarantine],
  ["POST", "/api/import/menu", "import:write", c.admin.importMenu],
];
function match(pattern, path) {
  const p = pattern.split("/"), a = path.split("/");
  if (p.length !== a.length) return null;
  const params = {};
  for (let i = 0; i < p.length; i++) {
    if (p[i].startsWith(":")) params[p[i].slice(1)] = decodeURIComponent(a[i]);
    else if (p[i] !== a[i]) return null;
  }
  return params;
}
async function route(store, req, body) {
  const url = new URL(req.url, "http://localhost");
  req.query = Object.fromEntries(url.searchParams);
  for (const [method, pattern, permission, handler] of routes) {
    if (method !== req.method) continue;
    const params = match(pattern, url.pathname);
    if (!params) continue;
    req.params = params;
    if (permission !== null) requirePermission(store, req, permission);
    return handler(store, req, body);
  }
  throw notFound(`No route ${req.method} ${url.pathname}`);
}
module.exports = { route, routes };
