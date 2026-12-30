"use strict";
const config = require("../config");
const { RESERVATION_HOLDING } = require("../models/constants");
const { badRequest, notFound, conflict } = require("../utils/errors");
const { requireFields, requireString, optionalString, requireInt, requireIsoDate } = require("../utils/validation");
const { nextId } = require("../utils/ids");
const { addMinutes, overlaps, dateKey } = require("../utils/time");
const audit = require("./auditService");

const endOf = (r) => addMinutes(new Date(r.startsAt), r.durationMinutes);

function get(store, id) {
  const r = store.find("reservations", id);
  if (!r) throw notFound(`Reservation ${id} not found`);
  return r;
}
function list(store, query = {}) {
  let items = [...store.reservations];
  if (query.status) items = items.filter((r) => r.status === query.status);
  if (query.date) items = items.filter((r) => dateKey(new Date(r.startsAt)) === query.date);
  if (query.tableId) items = items.filter((r) => r.tableId === query.tableId);
  return items.sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt));
}

// Does `tableId` already hold a confirmed/seated booking overlapping
// [startsAt, startsAt+duration)? Back-to-back bookings are allowed.
function hasConflict(store, tableId, startsAt, durationMinutes, ignoreId = null) {
  const start = new Date(startsAt);
  const end = addMinutes(start, durationMinutes);
  return store.reservations.some((r) =>
    r.id !== ignoreId && r.tableId === tableId && RESERVATION_HOLDING.includes(r.status) &&
    overlaps(start, end, new Date(r.startsAt), endOf(r)));
}

// Smallest table that fits the party and is free for the whole sitting —
// keeps big tables free for big parties.
function findTable(store, partySize, startsAt, durationMinutes) {
  return store.tables
    .filter((t) => t.capacity >= partySize && t.status !== "out_of_service")
    .filter((t) => !hasConflict(store, t.id, startsAt, durationMinutes))
    .sort((a, b) => a.capacity - b.capacity || a.label.localeCompare(b.label))[0] || null;
}

function create(store, actor, body) {
  requireFields(body, ["guestName", "partySize", "startsAt"]);
  const guestName = requireString(body, "guestName", { max: 80 });
  const partySize = requireInt(body, "partySize", { min: 1, max: 30 });
  const startsAt = requireIsoDate(body, "startsAt");
  const durationMinutes = body.durationMinutes === undefined
    ? config.defaultReservationMinutes
    : requireInt(body, "durationMinutes", { min: 30, max: 360 });
  const allowWaitlist = body.allowWaitlist !== false;

  let table = null;
  if (body.tableId) {
    table = store.find("tables", body.tableId);
    if (!table) throw notFound(`Table ${body.tableId} not found`);
    if (table.capacity < partySize) {
      throw badRequest(`Table ${table.label} seats ${table.capacity}, party is ${partySize}`);
    }
    if (table.status === "out_of_service") throw conflict(`Table ${table.label} is out of service`);
    if (hasConflict(store, table.id, startsAt, durationMinutes)) {
      if (!allowWaitlist) throw conflict(`Table ${table.label} is already booked for that time`);
      table = null; // fall through to the waitlist
    }
  } else {
    table = findTable(store, partySize, startsAt, durationMinutes);
    if (!table && !allowWaitlist) {
      throw conflict("No table fits that party size at that time");
    }
  }

  const reservation = {
    id: nextId(store, "RES"), guestName,
    contact: optionalString(body, "contact", { max: 120 }),
    partySize, startsAt: startsAt.toISOString(), durationMinutes,
    tableId: table ? table.id : null,
    status: table ? "confirmed" : "waitlisted",
    notes: optionalString(body, "notes"),
    createdAt: new Date().toISOString(),
  };
  store.reservations.push(reservation);
  audit.record(store, actor, "reservation.create", "reservation", reservation.id,
    `${guestName} x${partySize} ${reservation.status}${table ? ` @ ${table.label}` : ""}`);
  return reservation;
}

// Promote waitlisted parties (oldest first) into any table that now fits.
// A party that still does not fit stays queued and does not block smaller
// parties behind it. Returns the promoted reservations.
function promoteWaitlist(store, actor) {
  const promoted = [];
  const queue = store.reservations
    .filter((r) => r.status === "waitlisted")
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
  for (const r of queue) {
    const table = findTable(store, r.partySize, r.startsAt, r.durationMinutes);
    if (!table) continue;
    r.tableId = table.id;
    r.status = "confirmed";
    promoted.push(r);
    audit.record(store, actor, "reservation.promoted", "reservation", r.id, `waitlist -> ${table.label}`);
  }
  return promoted;
}

function seat(store, actor, id) {
  const r = get(store, id);
  if (r.status !== "confirmed") throw conflict(`Only a confirmed reservation can be seated (is "${r.status}")`);
  r.status = "seated";
  const table = r.tableId ? store.find("tables", r.tableId) : null;
  if (table && ["available", "reserved"].includes(table.status)) table.status = "seated";
  audit.record(store, actor, "reservation.seat", "reservation", r.id, table ? table.label : null);
  return r;
}

function finish(store, actor, id, status) {
  const r = get(store, id);
  const allowedFrom = {
    completed: ["seated", "confirmed"],
    cancelled: ["confirmed", "waitlisted"],
    no_show: ["confirmed"],
  }[status];
  if (!allowedFrom.includes(r.status)) {
    throw conflict(`Reservation cannot move from "${r.status}" to "${status}"`);
  }
  r.status = status;
  audit.record(store, actor, `reservation.${status}`, "reservation", r.id);
  if (status === "completed" && r.tableId) {
    const table = store.find("tables", r.tableId);
    if (table && ["seated", "ordering", "billing"].includes(table.status)) table.status = "cleaning";
  }
  // A freed slot may fit a waitlisted party.
  const promoted = promoteWaitlist(store, actor);
  return { reservation: r, promoted };
}

module.exports = {
  list, get, create, seat, promoteWaitlist, hasConflict, findTable,
  complete: (s, a, id) => finish(s, a, id, "completed"),
  cancel: (s, a, id) => finish(s, a, id, "cancelled"),
  noShow: (s, a, id) => finish(s, a, id, "no_show"),
};
