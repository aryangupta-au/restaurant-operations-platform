"use strict";
const tables = require("../services/tableService");
const { paginate } = require("../utils/pagination");
module.exports = {
  list: (store, req) => ({ status: 200, body: paginate(tables.list(store, req.query), req.query) }),
  floor: (store) => ({ status: 200, body: tables.floorSummary(store) }),
  get: (store, req) => ({ status: 200, body: tables.get(store, req.params.id) }),
  create: (store, req, body) => ({ status: 201, body: tables.create(store, req.user, body) }),
  transition: (store, req, body) => ({ status: 200, body: tables.transition(store, req.user, req.params.id, body) }),
};
