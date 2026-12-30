"use strict";
const inventory = require("../services/inventoryService");
module.exports = {
  list: (store) => ({ status: 200, body: { data: inventory.list(store) } }),
  low: (store) => ({ status: 200, body: { data: inventory.lowStock(store) } }),
  alerts: (store) => ({ status: 200, body: { data: [...store.alerts].reverse() } }),
  create: (store, req, body) => ({ status: 201, body: inventory.create(store, req.user, body) }),
  adjust: (store, req, body) => ({ status: 200, body: inventory.adjust(store, req.user, body) }),
};
