"use strict";
const { dateKey } = require("../utils/time");
const { totals } = require("./orderService");
const tables = require("./tableService");
const kitchen = require("./kitchenService");
const inventory = require("./inventoryService");

// Dashboard KPIs for one service date (defaults to today). Definitions:
//  covers          guests seated (completed/seated reservations) that date
//  revenue         GST-inclusive total of orders paid that date
//  tableTurnover   completed seatings / usable tables
//  noShowRate      no-shows / (completed + no-shows + seated) that date
function dashboard(store, query = {}) {
  const date = query.date || dateKey(new Date());
  const reservations = store.reservations.filter((r) => dateKey(new Date(r.startsAt)) === date);
  const seatedOrDone = reservations.filter((r) => ["seated", "completed"].includes(r.status));
  const noShows = reservations.filter((r) => r.status === "no_show");
  const covers = seatedOrDone.reduce((s, r) => s + r.partySize, 0);

  const paidOrders = store.orders.filter((o) =>
    o.status === "paid" && o.payments.some((p) => dateKey(new Date(p.at)) === date));
  const revenueCents = paidOrders.reduce((s, o) => s + totals(o).totalCents, 0);
  const gstCents = paidOrders.reduce((s, o) => s + totals(o).gstCents, 0);
  const usableTables = store.tables.filter((t) => t.status !== "out_of_service").length;
  const completedSeatings = reservations.filter((r) => r.status === "completed").length;

  return {
    date, currency: "AUD",
    covers,
    reservations: {
      total: reservations.length,
      confirmed: reservations.filter((r) => r.status === "confirmed").length,
      waitlisted: reservations.filter((r) => r.status === "waitlisted").length,
      completed: completedSeatings,
      noShows: noShows.length,
      cancelled: reservations.filter((r) => r.status === "cancelled").length,
    },
    noShowRatePercent: (seatedOrDone.length + noShows.length)
      ? Math.round((noShows.length / (seatedOrDone.length + noShows.length)) * 1000) / 10
      : null,
    revenueCents, gstCents, exGstCents: revenueCents - gstCents,
    paidOrders: paidOrders.length,
    averageSpendCents: paidOrders.length ? Math.round(revenueCents / paidOrders.length) : null,
    openOrders: store.orders.filter((o) => !["paid", "cancelled"].includes(o.status)).length,
    tableTurnover: usableTables ? Math.round((completedSeatings / usableTables) * 100) / 100 : null,
    floor: tables.floorSummary(store),
    kitchen: kitchen.slaSummary(store),
    lowStock: inventory.lowStock(store).map((i) => ({ id: i.id, name: i.name, stockQty: i.stockQty, unit: i.unit })),
    note: "Synthetic sample data for a portfolio demo; figures describe the seeded demo dataset only.",
  };
}

// Revenue split by order type and top dishes by quantity, for a date range.
function salesSummary(store, query = {}) {
  const from = query.from || "0000-01-01";
  const to = query.to || "9999-12-31";
  const paid = store.orders.filter((o) => o.status === "paid" &&
    o.payments.some((p) => { const d = dateKey(new Date(p.at)); return d >= from && d <= to; }));
  const byType = { dine_in: { orders: 0, revenueCents: 0 }, takeaway: { orders: 0, revenueCents: 0 } };
  const dishQty = new Map();
  for (const order of paid) {
    byType[order.type].orders += 1;
    byType[order.type].revenueCents += totals(order).totalCents;
    for (const line of order.lines) dishQty.set(line.name, (dishQty.get(line.name) || 0) + line.qty);
  }
  return {
    from, to, currency: "AUD", byType,
    totalRevenueCents: byType.dine_in.revenueCents + byType.takeaway.revenueCents,
    topDishes: [...dishQty.entries()].map(([name, qty]) => ({ name, qty }))
      .sort((a, b) => b.qty - a.qty).slice(0, 10),
  };
}
module.exports = { dashboard, salesSummary };
