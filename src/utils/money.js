"use strict";
const config = require("../config");
// All money is integer cents (AUD). Floats never touch prices or totals.
const isCents = (v) => Number.isInteger(v) && v >= 0;

// GST component inside a GST-inclusive total: total * rate / (1 + rate),
// i.e. total / 11 at 10%. Rounded to the nearest cent.
function gstComponent(totalCents) {
  return Math.round((totalCents * config.gstRate) / (1 + config.gstRate));
}
function priceBreakdown(totalCents) {
  const gstCents = gstComponent(totalCents);
  return { totalCents, gstCents, exGstCents: totalCents - gstCents };
}
const formatAud = (cents) =>
  `A$${(cents / 100).toFixed(2)}`;

// Parse a dollar string from CSV ("24.50", "$24.5", "24") into cents.
// Returns null when unparseable so importers can quarantine the row.
function parseDollarsToCents(value) {
  if (value === null || value === undefined) return null;
  const cleaned = String(value).trim().replace(/^\$/, "").replace(/,/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  return Math.round(Number(cleaned) * 100);
}

// Split `totalCents` into `parts` shares that sum exactly to the total;
// leftover cents go to the first shares (standard split-bill behaviour).
function splitEvenly(totalCents, parts) {
  const base = Math.floor(totalCents / parts);
  const remainder = totalCents - base * parts;
  return Array.from({ length: parts }, (_, i) => base + (i < remainder ? 1 : 0));
}

module.exports = { isCents, gstComponent, priceBreakdown, formatAud, parseDollarsToCents, splitEvenly };
