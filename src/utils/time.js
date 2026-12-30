"use strict";
const MINUTE = 60 * 1000;
const addMinutes = (date, minutes) => new Date(date.getTime() + minutes * MINUTE);
// Half-open interval overlap [aStart,aEnd) vs [bStart,bEnd): back-to-back
// bookings (one ends exactly when the next starts) do not conflict.
const overlaps = (aStart, aEnd, bStart, bEnd) => aStart < bEnd && bStart < aEnd;
const minutesBetween = (a, b) => Math.round((b.getTime() - a.getTime()) / MINUTE);
// YYYY-MM-DD in UTC for grouping; seed/report dates use explicit ISO times.
const dateKey = (date) => date.toISOString().slice(0, 10);
module.exports = { MINUTE, addMinutes, overlaps, minutesBetween, dateKey };
