"use strict";
const kitchen = require("../services/kitchenService");
module.exports = {
  queue: (store, req) => ({ status: 200, body: { data: kitchen.queue(store, req.query) } }),
  list: (store, req) => ({ status: 200, body: { data: kitchen.list(store, req.query) } }),
  get: (store, req) => ({ status: 200, body: kitchen.decorate(kitchen.get(store, req.params.id)) }),
  transition: (store, req, body) => ({ status: 200, body: kitchen.transition(store, req.user, req.params.id, body) }),
  priority: (store, req, body) => ({ status: 200, body: kitchen.setPriority(store, req.user, req.params.id, body) }),
  sla: (store) => ({ status: 200, body: kitchen.slaSummary(store) }),
};
