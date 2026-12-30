"use strict";
const staff = require("../services/staffService");
module.exports = {
  listStaff: (store) => ({ status: 200, body: { data: staff.listStaff(store) } }),
  createStaff: (store, req, body) => ({ status: 201, body: staff.createStaff(store, req.user, body) }),
  setActive: (store, req, body) => ({ status: 200, body: staff.setActive(store, req.user, req.params.id, body) }),
  listShifts: (store, req) => ({ status: 200, body: { data: staff.listShifts(store, req.query) } }),
  createShift: (store, req, body) => ({ status: 201, body: staff.createShift(store, req.user, body) }),
  transitionShift: (store, req, body) => ({ status: 200, body: staff.transitionShift(store, req.user, req.params.id, body) }),
};
