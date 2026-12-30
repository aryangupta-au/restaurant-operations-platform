"use strict";
const { buildSeed } = require("./seedData");

// In-memory store for the runnable demo. The PostgreSQL schema in db/ mirrors
// these collections table-for-table, so swapping in a real database is a
// store-layer change, not a service-layer rewrite.
class MemoryStore {
  constructor(seed = buildSeed()) {
    Object.assign(this, seed);
  }
  find(collection, id) {
    return this[collection].find((x) => x.id === id) || null;
  }
}
module.exports = { MemoryStore };
