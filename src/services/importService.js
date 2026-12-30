"use strict";
const { ALLERGENS, MENU_STATIONS } = require("../models/constants");
const { badRequest } = require("../utils/errors");
const { parseCsv } = require("../utils/csv");
const { parseDollarsToCents } = require("../utils/money");
const { nextId } = require("../utils/ids");
const audit = require("./auditService");

// Bulk menu CSV import with quarantine: valid rows import, invalid rows are
// stored with their line number and every reason they failed, instead of
// rejecting the whole file. Expected header:
//   name,category,price,allergens,prepMinutes,station
// price is GST-inclusive dollars ("24.50"); allergens are ";" separated.
function importMenuCsv(store, actor, csvText) {
  if (!csvText || !String(csvText).trim()) throw badRequest("CSV body is empty");
  const { headers, records } = parseCsv(csvText);
  const required = ["name", "category", "price"];
  const missing = required.filter((h) => !headers.includes(h));
  if (missing.length) throw badRequest(`CSV is missing column(s): ${missing.join(", ")}`, { headers });

  const imported = [], quarantined = [];
  for (const record of records) {
    const reasons = [];
    const name = (record.name || "").trim();
    if (!name) reasons.push("name is required");
    if (name && store.menuItems.some((i) => i.name.toLowerCase() === name.toLowerCase())) {
      reasons.push(`menu item "${name}" already exists`);
    }
    const category = store.categories.find(
      (c) => c.name.toLowerCase() === (record.category || "").trim().toLowerCase());
    if (!category) reasons.push(`unknown category "${record.category}"`);
    const priceCents = parseDollarsToCents(record.price);
    if (priceCents === null || priceCents === 0) reasons.push(`price "${record.price}" is not a positive dollar amount`);
    const allergens = (record.allergens || "").split(";").map((s) => s.trim().toLowerCase()).filter(Boolean);
    const unknownAllergens = allergens.filter((a) => !ALLERGENS.includes(a));
    if (unknownAllergens.length) reasons.push(`unknown allergen(s): ${unknownAllergens.join(", ")}`);
    let prepMinutes = 15;
    if (record.prepMinutes) {
      prepMinutes = Number(record.prepMinutes);
      if (!Number.isInteger(prepMinutes) || prepMinutes < 1 || prepMinutes > 120) {
        reasons.push(`prepMinutes "${record.prepMinutes}" must be an integer 1-120`);
      }
    }
    const station = (record.station || "pantry").trim().toLowerCase();
    if (!MENU_STATIONS.includes(station)) reasons.push(`unknown station "${record.station}"`);

    if (reasons.length) {
      const entry = {
        id: nextId(store, "QTN"), at: new Date().toISOString(), source: "menu-csv",
        line: record.__line, raw: { ...record }, reasons,
      };
      delete entry.raw.__line;
      store.quarantine.push(entry);
      quarantined.push({ line: record.__line, reasons });
      continue;
    }
    const item = {
      id: nextId(store, "MNU"), categoryId: category.id, name,
      description: (record.description || "").trim(),
      priceCents, allergens: [...new Set(allergens)], available: true,
      prepMinutes, station, recipe: [],
    };
    store.menuItems.push(item);
    imported.push(item);
  }
  audit.record(store, actor, "import.menu", "menuItem", null,
    `${imported.length} imported, ${quarantined.length} quarantined`);
  return { importedCount: imported.length, quarantinedCount: quarantined.length, imported, quarantined };
}
module.exports = { importMenuCsv };
