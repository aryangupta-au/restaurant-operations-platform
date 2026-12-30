"use strict";
const crypto = require("node:crypto");
// Human-friendly sequential ids per collection (TBL-1, ORD-7, ...) kept in the
// store counters; random suffix only where guessing must be hard (sessions).
function nextId(store, prefix) {
  store.counters[prefix] = (store.counters[prefix] || 0) + 1;
  return `${prefix}-${store.counters[prefix]}`;
}
const randomToken = () => crypto.randomBytes(32).toString("hex");
module.exports = { nextId, randomToken };
