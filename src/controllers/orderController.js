"use strict";
const orders = require("../services/orderService");
const { paginate } = require("../utils/pagination");
module.exports = {
  list: (store, req) => ({ status: 200, body: paginate(orders.list(store, req.query), req.query) }),
  get: (store, req) => ({ status: 200, body: orders.withTotals(orders.get(store, req.params.id)) }),
  create: (store, req, body) => ({ status: 201, body: orders.create(store, req.user, body) }),
  addLine: (store, req, body) => ({ status: 200, body: orders.addLine(store, req.user, req.params.id, body) }),
  removeLine: (store, req) => ({ status: 200, body: orders.removeLine(store, req.user, req.params.id, Number(req.params.index)) }),
  discount: (store, req, body) => ({ status: 200, body: orders.setDiscount(store, req.user, req.params.id, body) }),
  transition: (store, req, body) => ({ status: 200, body: orders.transition(store, req.user, req.params.id, body) }),
  pay: (store, req, body) => ({ status: 200, body: orders.pay(store, req.user, req.params.id, body) }),
  splitEqual: (store, req, body) => ({ status: 200, body: orders.splitEqual(store, req.params.id, body) }),
  splitByItems: (store, req, body) => ({ status: 200, body: orders.splitByItems(store, req.params.id, body) }),
};
