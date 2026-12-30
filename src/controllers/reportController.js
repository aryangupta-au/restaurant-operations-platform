"use strict";
const reports = require("../services/reportService");
module.exports = {
  dashboard: (store, req) => ({ status: 200, body: reports.dashboard(store, req.query) }),
  sales: (store, req) => ({ status: 200, body: reports.salesSummary(store, req.query) }),
};
