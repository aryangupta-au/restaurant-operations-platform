"use strict";
const auth = require("../services/authService");
module.exports = {
  login: (store, req, body) => ({ status: 200, body: auth.login(store, body) }),
  me: (store, req) => ({ status: 200, body: auth.publicUser(req.user) }),
  logout: (store, req) => ({ status: 200, body: auth.logout(store, req.token, req.user) }),
};
