"use strict";
const { TABLE_STATUSES, TABLE_TRANSITIONS, TABLE_ZONES } = require("../models/constants");
const { badRequest, notFound, conflict } = require("../utils/errors");
const { requireFields, requireString, requireInt, requireEnum } = require("../utils/validation");
const { nextId } = require("../utils/ids");
const audit = require("./auditService");

function list(store, query = {}) {
  let items = [...store.tables];
  if (query.zone) items = items.filter((t) => t.zone === query.zone);
  if (query.status) items = items.filter((t) => t.status === query.status);
  if (query.minCapacity) items = items.filter((t) => t.capacity >= Number(query.minCapacity));
  return items.sort((a, b) => a.label.localeCompare(b.label));
}
function get(store, id) {
  const table = store.find("tables", id);
  if (!table) throw notFound(`Table ${id} not found`);
  return table;
}
function create(store, actor, body) {
  requireFields(body, ["label", "zone", "capacity"]);
  const label = requireString(body, "label", { max: 20 });
  if (store.tables.some((t) => t.label.toLowerCase() === label.toLowerCase())) {
    throw conflict(`Table label "${label}" already exists`);
  }
  const table = {
    id: nextId(store, "TBL"), label,
    zone: requireEnum(body, "zone", TABLE_ZONES),
    capacity: requireInt(body, "capacity", { min: 1, max: 30 }),
    status: "available",
  };
  store.tables.push(table);
  audit.record(store, actor, "table.create", "table", table.id, label);
  return table;
}
function transition(store, actor, id, body) {
  requireFields(body, ["status"]);
  const to = requireEnum(body, "status", TABLE_STATUSES);
  const table = get(store, id);
  if (table.status === to) return table;
  const allowed = TABLE_TRANSITIONS[table.status] || [];
  if (!allowed.includes(to)) {
    throw conflict(`Table ${table.label} cannot move from "${table.status}" to "${to}"`, { allowed });
  }
  const from = table.status;
  table.status = to;
  audit.record(store, actor, "table.transition", "table", table.id, `${from} -> ${to}`);
  return table;
}
// Floor-plan summary used by the dashboard and the host stand.
function floorSummary(store) {
  const byStatus = Object.fromEntries(TABLE_STATUSES.map((s) => [s, 0]));
  let seatsTotal = 0, seatsOccupied = 0;
  for (const t of store.tables) {
    byStatus[t.status] += 1;
    if (t.status !== "out_of_service") seatsTotal += t.capacity;
    if (["seated", "ordering", "billing"].includes(t.status)) seatsOccupied += t.capacity;
  }
  return { tables: store.tables.length, byStatus, seatsTotal, seatsOccupied };
}
module.exports = { list, get, create, transition, floorSummary };
