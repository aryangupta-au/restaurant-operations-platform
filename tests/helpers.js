"use strict";
const { MemoryStore } = require("../src/store/memoryStore");
const fresh = () => new MemoryStore();
const actor = (store, role) => store.users.find((u) => u.role === role);
// ISO time `dayOffset` days from today at a UTC hour — keeps tests clear of
// the seeded same-day bookings whatever time the suite runs.
function at(hour, minute = 0, dayOffset = 2) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + dayOffset);
  d.setUTCHours(hour, minute, 0, 0);
  return d.toISOString();
}
module.exports = { fresh, actor, at };
