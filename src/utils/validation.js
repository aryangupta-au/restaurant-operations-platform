"use strict";
const { badRequest } = require("./errors");

function requireFields(body, fields) {
  const missing = fields.filter(
    (f) => body === null || body === undefined || body[f] === undefined || body[f] === null || body[f] === ""
  );
  if (missing.length) throw badRequest(`Missing required field(s): ${missing.join(", ")}`, { missing });
}
function requireString(body, field, { min = 1, max = 200 } = {}) {
  const v = body[field];
  if (typeof v !== "string" || v.trim().length < min || v.trim().length > max) {
    throw badRequest(`Field "${field}" must be a string of ${min}-${max} characters`);
  }
  return v.trim();
}
function optionalString(body, field, { max = 500 } = {}) {
  if (body[field] === undefined || body[field] === null) return null;
  if (typeof body[field] !== "string" || body[field].length > max) {
    throw badRequest(`Field "${field}" must be a string up to ${max} characters`);
  }
  return body[field].trim() || null;
}
function requireInt(body, field, { min = 0, max = Number.MAX_SAFE_INTEGER } = {}) {
  const v = body[field];
  if (!Number.isInteger(v) || v < min || v > max) {
    throw badRequest(`Field "${field}" must be an integer between ${min} and ${max}`);
  }
  return v;
}
function requireEnum(body, field, allowed) {
  if (!allowed.includes(body[field])) {
    throw badRequest(`Field "${field}" must be one of: ${allowed.join(", ")}`);
  }
  return body[field];
}
function requireIsoDate(body, field) {
  const d = new Date(body[field]);
  if (body[field] === undefined || Number.isNaN(d.getTime())) {
    throw badRequest(`Field "${field}" must be a valid ISO date/time`);
  }
  return d;
}
const isEmail = (v) => typeof v === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

module.exports = { requireFields, requireString, optionalString, requireInt, requireEnum, requireIsoDate, isEmail };
