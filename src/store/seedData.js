"use strict";
const { hashPassword } = require("../utils/auth");

// Synthetic Australian sample data for a fictional Melbourne restaurant,
// "Wattle & Vine (sample)". Every name, guest and figure is invented and
// labelled sample data; nothing here describes a real business.
// Dates are anchored to "today" at seed time so the dashboard, floor plan
// and kitchen queue always show a plausible service day whenever it runs.
function at(hour, minute = 0, dayOffset = 0) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + dayOffset);
  d.setUTCHours(hour, minute, 0, 0);
  return d.toISOString();
}

function buildSeed() {
  const users = [
    { id: "USR-1", name: "Ava Manager (sample)", email: "manager@example.com.au", role: "manager", active: true, passwordHash: hashPassword("Manager123!") },
    { id: "USR-2", name: "Admin (sample)", email: "admin@example.com.au", role: "admin", active: true, passwordHash: hashPassword("Admin123!") },
    { id: "USR-3", name: "Will Waiter (sample)", email: "waiter@example.com.au", role: "waiter", active: true, passwordHash: hashPassword("Waiter123!") },
    { id: "USR-4", name: "Hana Host (sample)", email: "host@example.com.au", role: "host", active: true, passwordHash: hashPassword("Host123!") },
    { id: "USR-5", name: "Kai Kitchen (sample)", email: "kitchen@example.com.au", role: "kitchen", active: true, passwordHash: hashPassword("Kitchen123!") },
    { id: "USR-6", name: "Vic Viewer (sample)", email: "viewer@example.com.au", role: "viewer", active: true, passwordHash: hashPassword("Viewer123!") },
  ];

  const tables = [
    { id: "TBL-1", label: "T1", zone: "dining", capacity: 2, status: "seated" },
    { id: "TBL-2", label: "T2", zone: "dining", capacity: 2, status: "available" },
    { id: "TBL-3", label: "T3", zone: "dining", capacity: 4, status: "ordering" },
    { id: "TBL-4", label: "T4", zone: "dining", capacity: 4, status: "available" },
    { id: "TBL-5", label: "T5", zone: "dining", capacity: 6, status: "reserved" },
    { id: "TBL-6", label: "T6", zone: "alfresco", capacity: 4, status: "available" },
    { id: "TBL-7", label: "T7", zone: "alfresco", capacity: 2, status: "cleaning" },
    { id: "TBL-8", label: "B1", zone: "bar", capacity: 2, status: "available" },
    { id: "TBL-9", label: "P1", zone: "private", capacity: 10, status: "available" },
    { id: "TBL-10", label: "T8", zone: "dining", capacity: 8, status: "out_of_service" },
  ];

  const categories = [
    { id: "CAT-1", name: "Starters", sortOrder: 1 },
    { id: "CAT-2", name: "Mains", sortOrder: 2 },
    { id: "CAT-3", name: "Pizza", sortOrder: 3 },
    { id: "CAT-4", name: "Desserts", sortOrder: 4 },
    { id: "CAT-5", name: "Drinks", sortOrder: 5 },
  ];

  const ingredients = [
    { id: "ING-1", name: "Sourdough loaf (sample)", unit: "loaf", stockQty: 18, lowThreshold: 6 },
    { id: "ING-2", name: "Burrata (sample)", unit: "piece", stockQty: 9, lowThreshold: 8 },
    { id: "ING-3", name: "Beef patty (sample)", unit: "piece", stockQty: 24, lowThreshold: 10 },
    { id: "ING-4", name: "Barramundi fillet (sample)", unit: "piece", stockQty: 7, lowThreshold: 8 },
    { id: "ING-5", name: "Pizza dough (sample)", unit: "base", stockQty: 30, lowThreshold: 10 },
    { id: "ING-6", name: "Mozzarella (sample)", unit: "kg", stockQty: 6, lowThreshold: 2 },
    { id: "ING-7", name: "Potato chips (sample)", unit: "kg", stockQty: 14, lowThreshold: 5 },
    { id: "ING-8", name: "Chicken breast (sample)", unit: "piece", stockQty: 16, lowThreshold: 8 },
    { id: "ING-9", name: "Pasta (sample)", unit: "kg", stockQty: 5, lowThreshold: 2 },
    { id: "ING-10", name: "Coffee beans (sample)", unit: "kg", stockQty: 3, lowThreshold: 2 },
    { id: "ING-11", name: "Chocolate (sample)", unit: "kg", stockQty: 4, lowThreshold: 1 },
    { id: "ING-12", name: "Avocado (sample)", unit: "piece", stockQty: 5, lowThreshold: 6 },
  ];

  // priceCents is GST-inclusive, as Australian consumer prices must be.
  const menuItems = [
    { id: "MNU-1", categoryId: "CAT-1", name: "Sourdough & whipped ricotta (sample)", description: "Grilled sourdough, lemon, herbs.", priceCents: 1400, allergens: ["gluten", "dairy"], available: true, prepMinutes: 8, station: "pantry", recipe: [{ ingredientId: "ING-1", qty: 1 }] },
    { id: "MNU-2", categoryId: "CAT-1", name: "Burrata & heirloom tomato (sample)", description: "Basil oil, aged balsamic.", priceCents: 2100, allergens: ["dairy"], available: true, prepMinutes: 10, station: "pantry", recipe: [{ ingredientId: "ING-2", qty: 1 }] },
    { id: "MNU-3", categoryId: "CAT-1", name: "Smashed avo & dukkah (sample)", description: "On sourdough, poached egg.", priceCents: 1900, allergens: ["gluten", "egg", "sesame"], available: true, prepMinutes: 12, station: "pantry", recipe: [{ ingredientId: "ING-1", qty: 1 }, { ingredientId: "ING-12", qty: 1 }] },
    { id: "MNU-4", categoryId: "CAT-2", name: "Wagyu beef burger (sample)", description: "Cheddar, pickles, chips.", priceCents: 2900, allergens: ["gluten", "dairy", "egg"], available: true, prepMinutes: 18, station: "grill", recipe: [{ ingredientId: "ING-3", qty: 1 }, { ingredientId: "ING-7", qty: 1 }] },
    { id: "MNU-5", categoryId: "CAT-2", name: "Crispy-skin barramundi (sample)", description: "Fennel, citrus beurre blanc.", priceCents: 3800, allergens: ["fish", "dairy"], available: true, prepMinutes: 20, station: "grill", recipe: [{ ingredientId: "ING-4", qty: 1 }] },
    { id: "MNU-6", categoryId: "CAT-2", name: "Chicken parmigiana (sample)", description: "Napoli, mozzarella, chips, salad.", priceCents: 3100, allergens: ["gluten", "dairy", "egg"], available: true, prepMinutes: 22, station: "fryer", recipe: [{ ingredientId: "ING-8", qty: 1 }, { ingredientId: "ING-7", qty: 1 }] },
    { id: "MNU-7", categoryId: "CAT-2", name: "Wild mushroom pasta (sample)", description: "Hand-cut pasta, pecorino.", priceCents: 2800, allergens: ["gluten", "dairy", "egg"], available: true, prepMinutes: 16, station: "pantry", recipe: [{ ingredientId: "ING-9", qty: 1 }] },
    { id: "MNU-8", categoryId: "CAT-3", name: "Margherita pizza (sample)", description: "San Marzano tomato, fior di latte.", priceCents: 2400, allergens: ["gluten", "dairy"], available: true, prepMinutes: 14, station: "pizza", recipe: [{ ingredientId: "ING-5", qty: 1 }, { ingredientId: "ING-6", qty: 1 }] },
    { id: "MNU-9", categoryId: "CAT-3", name: "Spicy salami pizza (sample)", description: "Hot honey, mozzarella.", priceCents: 2900, allergens: ["gluten", "dairy"], available: false, prepMinutes: 14, station: "pizza", recipe: [{ ingredientId: "ING-5", qty: 1 }, { ingredientId: "ING-6", qty: 1 }] },
    { id: "MNU-10", categoryId: "CAT-4", name: "Chocolate fondant (sample)", description: "Salted caramel, vanilla bean gelato.", priceCents: 1600, allergens: ["dairy", "egg", "gluten"], available: true, prepMinutes: 15, station: "dessert", recipe: [{ ingredientId: "ING-11", qty: 1 }] },
    { id: "MNU-11", categoryId: "CAT-4", name: "Pavlova (sample)", description: "Passionfruit, kiwi, chantilly.", priceCents: 1500, allergens: ["egg", "dairy"], available: true, prepMinutes: 8, station: "dessert", recipe: [] },
    { id: "MNU-12", categoryId: "CAT-5", name: "Flat white (sample)", description: "Double shot, local milk.", priceCents: 550, allergens: ["dairy"], available: true, prepMinutes: 4, station: "coffee", recipe: [{ ingredientId: "ING-10", qty: 1 }] },
    { id: "MNU-13", categoryId: "CAT-5", name: "Yarra Valley pinot noir glass (sample)", description: "150 ml pour. 18+ only.", priceCents: 1900, allergens: ["sulphites"], available: true, prepMinutes: 3, station: "bar", recipe: [] },
    { id: "MNU-14", categoryId: "CAT-5", name: "Fresh orange juice (sample)", description: "Cold-pressed daily.", priceCents: 900, allergens: [], available: true, prepMinutes: 5, station: "bar", recipe: [] },
  ];

  const reservations = [
    { id: "RES-1", guestName: "Sample Guest A", contact: "guest.a@example.com.au", partySize: 2, startsAt: at(12, 0), durationMinutes: 90, tableId: "TBL-2", status: "completed", notes: null, createdAt: at(9, 0) },
    { id: "RES-2", guestName: "Sample Guest B", contact: "guest.b@example.com.au", partySize: 4, startsAt: at(12, 30), durationMinutes: 90, tableId: "TBL-4", status: "completed", notes: "Window seat if possible (sample).", createdAt: at(9, 5) },
    { id: "RES-3", guestName: "Sample Guest C", contact: "guest.c@example.com.au", partySize: 3, startsAt: at(13, 0), durationMinutes: 90, tableId: "TBL-6", status: "no_show", notes: null, createdAt: at(9, 10) },
    { id: "RES-4", guestName: "Sample Guest D", contact: "guest.d@example.com.au", partySize: 6, startsAt: at(19, 0), durationMinutes: 120, tableId: "TBL-5", status: "confirmed", notes: "Birthday (sample).", createdAt: at(10, 0) },
    { id: "RES-5", guestName: "Sample Guest E", contact: "guest.e@example.com.au", partySize: 2, startsAt: at(19, 30), durationMinutes: 90, tableId: null, status: "waitlisted", notes: null, createdAt: at(10, 15) },
    { id: "RES-6", guestName: "Sample Guest F", contact: "guest.f@example.com.au", partySize: 8, startsAt: at(18, 0, 1), durationMinutes: 120, tableId: "TBL-9", status: "confirmed", notes: null, createdAt: at(10, 20) },
  ];

  const orders = [
    {
      id: "ORD-1", type: "dine_in", tableId: "TBL-2", guestName: "Sample Guest A", status: "paid",
      lines: [
        { menuItemId: "MNU-3", name: "Smashed avo & dukkah (sample)", qty: 2, unitPriceCents: 1900, allergens: ["gluten", "egg", "sesame"], notes: null },
        { menuItemId: "MNU-12", name: "Flat white (sample)", qty: 2, unitPriceCents: 550, allergens: ["dairy"], notes: "Oat milk for one (sample)." },
      ],
      discount: null, payments: [{ method: "card", amountCents: 4900, at: at(13, 20) }],
      createdAt: at(12, 5), updatedAt: at(13, 20),
    },
    {
      id: "ORD-2", type: "takeaway", tableId: null, guestName: "Sample Takeaway", status: "paid",
      lines: [
        { menuItemId: "MNU-8", name: "Margherita pizza (sample)", qty: 1, unitPriceCents: 2400, allergens: ["gluten", "dairy"], notes: null },
      ],
      discount: { type: "percent", value: 10, reason: "Sample promo" },
      payments: [{ method: "card", amountCents: 2160, at: at(13, 45) }],
      createdAt: at(13, 25), updatedAt: at(13, 45),
    },
    {
      id: "ORD-3", type: "dine_in", tableId: "TBL-3", guestName: "Walk-in (sample)", status: "sent_to_kitchen",
      lines: [
        { menuItemId: "MNU-4", name: "Wagyu beef burger (sample)", qty: 2, unitPriceCents: 2900, allergens: ["gluten", "dairy", "egg"], notes: "One medium-rare (sample)." },
        { menuItemId: "MNU-5", name: "Crispy-skin barramundi (sample)", qty: 1, unitPriceCents: 3800, allergens: ["fish", "dairy"], notes: null },
      ],
      discount: null, payments: [], createdAt: at(18, 40), updatedAt: at(18, 45),
    },
    {
      id: "ORD-4", type: "dine_in", tableId: "TBL-1", guestName: "Walk-in (sample)", status: "open",
      lines: [
        { menuItemId: "MNU-2", name: "Burrata & heirloom tomato (sample)", qty: 1, unitPriceCents: 2100, allergens: ["dairy"], notes: null },
      ],
      discount: null, payments: [], createdAt: at(18, 50), updatedAt: at(18, 50),
    },
  ];

  const tickets = [
    {
      id: "TKT-1", orderId: "ORD-3", tableLabel: "T3", priority: "normal", status: "queued",
      items: [
        { menuItemId: "MNU-4", name: "Wagyu beef burger (sample)", qty: 2, station: "grill", prepMinutes: 18, notes: "One medium-rare (sample)." },
        { menuItemId: "MNU-5", name: "Crispy-skin barramundi (sample)", qty: 1, station: "grill", prepMinutes: 20, notes: null },
      ],
      queuedAt: at(18, 45), dueAt: at(19, 5), startedAt: null, readyAt: null, servedAt: null,
    },
  ];

  const shifts = [
    { id: "SHF-1", staffId: "USR-1", date: at(0).slice(0, 10), startsAt: at(16, 0), endsAt: at(23, 0), role: "manager", status: "confirmed" },
    { id: "SHF-2", staffId: "USR-3", date: at(0).slice(0, 10), startsAt: at(17, 0), endsAt: at(23, 0), role: "waiter", status: "confirmed" },
    { id: "SHF-3", staffId: "USR-5", date: at(0).slice(0, 10), startsAt: at(16, 30), endsAt: at(22, 30), role: "kitchen", status: "scheduled" },
    { id: "SHF-4", staffId: "USR-4", date: at(0, 0, 1).slice(0, 10), startsAt: at(17, 0, 1), endsAt: at(22, 0, 1), role: "host", status: "scheduled" },
  ];

  return {
    users, tables, categories, ingredients, menuItems,
    reservations, orders, tickets, shifts,
    sessions: new Map(), auditLog: [], quarantine: [], alerts: [],
    counters: { USR: 6, TBL: 10, CAT: 5, ING: 12, MNU: 14, RES: 6, ORD: 4, TKT: 1, SHF: 4, AUD: 0, QTN: 0, ALT: 0 },
  };
}

module.exports = { buildSeed };
