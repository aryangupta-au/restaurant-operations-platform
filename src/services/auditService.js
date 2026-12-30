"use strict";
const { nextId } = require("../utils/ids");
// Append-only audit trail: who did what, in which role, and when.
function record(store, actor, action, entity, entityId, detail = null) {
  const entry = {
    id: nextId(store, "AUD"),
    at: new Date().toISOString(),
    actorId: actor ? actor.id : null,
    actorRole: actor ? actor.role : null,
    action, entity, entityId, detail,
  };
  store.auditLog.push(entry);
  return entry;
}
const list = (store) => [...store.auditLog].reverse();
module.exports = { record, list };
