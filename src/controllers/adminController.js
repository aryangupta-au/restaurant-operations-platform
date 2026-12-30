"use strict";
const audit = require("../services/auditService");
const { importMenuCsv } = require("../services/importService");
const { paginate } = require("../utils/pagination");
module.exports = {
  audit: (store, req) => ({ status: 200, body: paginate(audit.list(store), req.query) }),
  quarantine: (store, req) => ({ status: 200, body: paginate([...store.quarantine].reverse(), req.query) }),
  importMenu: (store, req, body) => ({
    status: 200,
    body: importMenuCsv(store, req.user, body.__raw !== undefined ? body.__raw : body.csv),
  }),
};
