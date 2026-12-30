"use strict";
// Domain vocabularies shared by services, validation and the frontend types.

// Staff roles. Permissions (below) are what routes actually check, because
// kitchen and front-of-house are parallel specialisations, not a hierarchy.
const ROLES = ["admin", "manager", "waiter", "host", "kitchen", "viewer"];

const PERMISSIONS = {
  admin: ["*"],
  manager: [
    "tables:read", "tables:write", "reservations:read", "reservations:write",
    "menu:read", "menu:write", "orders:read", "orders:write", "orders:pay",
    "kitchen:read", "kitchen:write", "inventory:read", "inventory:write",
    "staff:read", "staff:write", "reports:read", "audit:read", "import:write",
  ],
  waiter: [
    "tables:read", "tables:write", "reservations:read", "reservations:write",
    "menu:read", "orders:read", "orders:write", "orders:pay",
    "kitchen:read", "inventory:read",
  ],
  host: [
    "tables:read", "tables:write", "reservations:read", "reservations:write",
    "menu:read", "orders:read",
  ],
  kitchen: [
    "menu:read", "orders:read", "kitchen:read", "kitchen:write",
    "inventory:read", "inventory:write",
  ],
  viewer: [
    "tables:read", "reservations:read", "menu:read", "orders:read",
    "kitchen:read", "inventory:read", "reports:read",
  ],
};

function hasPermission(role, permission) {
  const granted = PERMISSIONS[role] || [];
  return granted.includes("*") || granted.includes(permission);
}

// Table status lifecycle. Only the listed transitions are legal; anything
// else is rejected so the floor plan can never jump billing -> seated, etc.
const TABLE_STATUSES = [
  "available", "reserved", "seated", "ordering",
  "billing", "cleaning", "out_of_service",
];
const TABLE_TRANSITIONS = {
  available: ["reserved", "seated", "out_of_service"],
  reserved: ["seated", "available"],
  seated: ["ordering", "billing", "available"],
  ordering: ["billing", "seated"],
  billing: ["cleaning", "available"],
  cleaning: ["available", "out_of_service"],
  out_of_service: ["available"],
};
const TABLE_ZONES = ["dining", "bar", "alfresco", "private"];

const RESERVATION_STATUSES = [
  "confirmed", "waitlisted", "seated", "completed", "cancelled", "no_show",
];
// Statuses that hold a table for overlap purposes.
const RESERVATION_HOLDING = ["confirmed", "seated"];

// Allergen flags follow the common Australian menu-labelling set. This is a
// labelling aid only — it does not replace asking the guest.
const ALLERGENS = [
  "gluten", "dairy", "egg", "peanut", "tree_nut", "soy",
  "fish", "shellfish", "sesame", "sulphites",
];
const MENU_STATIONS = ["grill", "pantry", "fryer", "pizza", "dessert", "bar", "coffee"];

const ORDER_TYPES = ["dine_in", "takeaway"];
const ORDER_STATUSES = [
  "open", "sent_to_kitchen", "preparing", "ready",
  "served", "billed", "paid", "cancelled",
];
const ORDER_TRANSITIONS = {
  open: ["sent_to_kitchen", "cancelled"],
  sent_to_kitchen: ["preparing", "cancelled"],
  preparing: ["ready"],
  ready: ["served"],
  served: ["billed"],
  billed: ["paid"],
  paid: [],
  cancelled: [],
};

const TICKET_STATUSES = ["queued", "preparing", "ready", "served", "cancelled"];
const TICKET_TRANSITIONS = {
  queued: ["preparing", "cancelled"],
  preparing: ["ready"],
  ready: ["served"],
  served: [],
  cancelled: [],
};
const TICKET_PRIORITIES = ["normal", "high", "rush"];

const SHIFT_STATUSES = ["scheduled", "confirmed", "completed", "cancelled"];
const PAYMENT_METHODS = ["card", "cash", "voucher"];

module.exports = {
  ROLES, PERMISSIONS, hasPermission,
  TABLE_STATUSES, TABLE_TRANSITIONS, TABLE_ZONES,
  RESERVATION_STATUSES, RESERVATION_HOLDING,
  ALLERGENS, MENU_STATIONS,
  ORDER_TYPES, ORDER_STATUSES, ORDER_TRANSITIONS,
  TICKET_STATUSES, TICKET_TRANSITIONS, TICKET_PRIORITIES,
  SHIFT_STATUSES, PAYMENT_METHODS,
};
