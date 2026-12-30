"use strict";
const { ROLES, SHIFT_STATUSES } = require("../models/constants");
const { badRequest, notFound, conflict } = require("../utils/errors");
const { requireFields, requireString, requireEnum, requireIsoDate, isEmail } = require("../utils/validation");
const { hashPassword } = require("../utils/auth");
const { nextId } = require("../utils/ids");
const { overlaps } = require("../utils/time");
const audit = require("./auditService");
const { publicUser } = require("./authService");

const listStaff = (store) => store.users.map(publicUser);
function createStaff(store, actor, body) {
  requireFields(body, ["name", "email", "password", "role"]);
  if (!isEmail(body.email)) throw badRequest("Field \"email\" must be a valid email address");
  if (store.users.some((u) => u.email.toLowerCase() === String(body.email).toLowerCase())) {
    throw conflict(`Email ${body.email} is already registered`);
  }
  if (typeof body.password !== "string" || body.password.length < 8) {
    throw badRequest("Password must be at least 8 characters");
  }
  const user = {
    id: nextId(store, "USR"),
    name: requireString(body, "name", { max: 80 }),
    email: String(body.email).toLowerCase(),
    role: requireEnum(body, "role", ROLES),
    active: true,
    passwordHash: hashPassword(body.password),
  };
  store.users.push(user);
  audit.record(store, actor, "staff.create", "user", user.id, `${user.email} (${user.role})`);
  return publicUser(user);
}
function setActive(store, actor, id, body) {
  const user = store.find("users", id);
  if (!user) throw notFound(`Staff member ${id} not found`);
  if (typeof body.active !== "boolean") throw badRequest("Field \"active\" must be a boolean");
  user.active = body.active;
  audit.record(store, actor, "staff.active", "user", user.id, String(body.active));
  return publicUser(user);
}

function listShifts(store, query = {}) {
  let items = [...store.shifts];
  if (query.staffId) items = items.filter((s) => s.staffId === query.staffId);
  if (query.date) items = items.filter((s) => s.date === query.date);
  if (query.status) items = items.filter((s) => s.status === query.status);
  return items.sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt))
    .map((s) => ({ ...s, staffName: (store.find("users", s.staffId) || {}).name || null }));
}
function createShift(store, actor, body) {
  requireFields(body, ["staffId", "startsAt", "endsAt"]);
  const staff = store.find("users", body.staffId);
  if (!staff) throw notFound(`Staff member ${body.staffId} not found`);
  const startsAt = requireIsoDate(body, "startsAt");
  const endsAt = requireIsoDate(body, "endsAt");
  if (endsAt <= startsAt) throw badRequest("Shift must end after it starts");
  const hours = (endsAt - startsAt) / 3600000;
  if (hours > 16) throw badRequest("A single shift cannot exceed 16 hours");
  const clash = store.shifts.some((s) =>
    s.staffId === staff.id && s.status !== "cancelled" &&
    overlaps(startsAt, endsAt, new Date(s.startsAt), new Date(s.endsAt)));
  if (clash) throw conflict(`${staff.name} already has a shift overlapping that time`);
  const shift = {
    id: nextId(store, "SHF"), staffId: staff.id,
    date: startsAt.toISOString().slice(0, 10),
    startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString(),
    role: body.role === undefined ? staff.role : requireEnum(body, "role", ROLES),
    status: "scheduled",
  };
  store.shifts.push(shift);
  audit.record(store, actor, "shift.create", "shift", shift.id, `${staff.name} ${shift.date}`);
  return shift;
}
function transitionShift(store, actor, id, body) {
  requireFields(body, ["status"]);
  const shift = store.find("shifts", id);
  if (!shift) throw notFound(`Shift ${id} not found`);
  const to = requireEnum(body, "status", SHIFT_STATUSES);
  const allowed = {
    scheduled: ["confirmed", "cancelled"],
    confirmed: ["completed", "cancelled"],
    completed: [], cancelled: [],
  }[shift.status];
  if (!allowed.includes(to)) throw conflict(`Shift cannot move from "${shift.status}" to "${to}"`, { allowed });
  shift.status = to;
  audit.record(store, actor, "shift.transition", "shift", shift.id, `-> ${to}`);
  return shift;
}
module.exports = { listStaff, createStaff, setActive, listShifts, createShift, transitionShift };
