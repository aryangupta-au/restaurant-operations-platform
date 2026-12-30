"use strict";
const config = require("../config");
const { verifyPassword, hashToken } = require("../utils/auth");
const { randomToken } = require("../utils/ids");
const { unauthorized, badRequest } = require("../utils/errors");
const { requireFields, isEmail } = require("../utils/validation");
const audit = require("./auditService");

const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, active: u.active });

function login(store, body) {
  requireFields(body, ["email", "password"]);
  if (!isEmail(body.email)) throw badRequest("Field \"email\" must be a valid email address");
  const user = store.users.find((u) => u.email.toLowerCase() === String(body.email).toLowerCase());
  // Same error for unknown email and wrong password: no account enumeration.
  if (!user || !user.active || !verifyPassword(String(body.password), user.passwordHash)) {
    throw unauthorized("Invalid email or password");
  }
  const token = randomToken();
  const expiresAt = new Date(Date.now() + config.sessionTtlSeconds * 1000);
  store.sessions.set(hashToken(token), { userId: user.id, expiresAt: expiresAt.toISOString() });
  audit.record(store, user, "auth.login", "user", user.id);
  return { token, expiresAt: expiresAt.toISOString(), user: publicUser(user) };
}

function authenticate(store, token) {
  if (!token) throw unauthorized();
  const session = store.sessions.get(hashToken(token));
  if (!session) throw unauthorized("Invalid or expired session");
  if (new Date(session.expiresAt) <= new Date()) {
    store.sessions.delete(hashToken(token));
    throw unauthorized("Session expired");
  }
  const user = store.find("users", session.userId);
  if (!user || !user.active) throw unauthorized("Account is not active");
  return user;
}

function logout(store, token, actor) {
  if (token) store.sessions.delete(hashToken(token));
  audit.record(store, actor, "auth.logout", "user", actor ? actor.id : null);
  return { loggedOut: true };
}

module.exports = { login, authenticate, logout, publicUser };
