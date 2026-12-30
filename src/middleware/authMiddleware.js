"use strict";
const { hasPermission } = require("../models/constants");
const { forbidden } = require("../utils/errors");
const authService = require("../services/authService");

const bearerToken = (req) => {
  const header = String(req.headers.authorization || "");
  return header.startsWith("Bearer ") ? header.slice(7) : null;
};
// Authenticates the session and checks the route's permission against the
// caller's role. Attaches req.user / req.token for controllers.
function requirePermission(store, req, permission) {
  const token = bearerToken(req);
  const user = authService.authenticate(store, token);
  req.user = user;
  req.token = token;
  if (permission && !hasPermission(user.role, permission)) {
    throw forbidden(`Role "${user.role}" does not have permission "${permission}"`);
  }
  return user;
}
module.exports = { requirePermission, bearerToken };
