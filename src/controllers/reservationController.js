"use strict";
const reservations = require("../services/reservationService");
const { paginate } = require("../utils/pagination");
module.exports = {
  list: (store, req) => ({ status: 200, body: paginate(reservations.list(store, req.query), req.query) }),
  get: (store, req) => ({ status: 200, body: reservations.get(store, req.params.id) }),
  create: (store, req, body) => ({ status: 201, body: reservations.create(store, req.user, body) }),
  seat: (store, req) => ({ status: 200, body: reservations.seat(store, req.user, req.params.id) }),
  complete: (store, req) => ({ status: 200, body: reservations.complete(store, req.user, req.params.id) }),
  cancel: (store, req) => ({ status: 200, body: reservations.cancel(store, req.user, req.params.id) }),
  noShow: (store, req) => ({ status: 200, body: reservations.noShow(store, req.user, req.params.id) }),
  promote: (store, req) => ({ status: 200, body: { promoted: reservations.promoteWaitlist(store, req.user) } }),
};
