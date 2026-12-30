// API shapes mirroring src/models/constants.js and the service responses.
export type Role = "admin" | "manager" | "waiter" | "host" | "kitchen" | "viewer";

export interface User { id: string; name: string; email: string; role: Role; active: boolean }

export type TableStatus =
  | "available" | "reserved" | "seated" | "ordering"
  | "billing" | "cleaning" | "out_of_service";
export interface RestaurantTable {
  id: string; label: string; zone: string; capacity: number; status: TableStatus;
}

export interface Reservation {
  id: string; guestName: string; contact: string | null; partySize: number;
  startsAt: string; durationMinutes: number; tableId: string | null;
  status: "confirmed" | "waitlisted" | "seated" | "completed" | "cancelled" | "no_show";
  notes: string | null; createdAt: string;
}

export interface MenuCategory { id: string; name: string; sortOrder: number }
export interface MenuItem {
  id: string; categoryId: string; name: string; description: string;
  priceCents: number; allergens: string[]; available: boolean;
  prepMinutes: number; station: string;
  recipe: { ingredientId: string; qty: number }[];
}

export interface OrderLine {
  menuItemId: string; name: string; qty: number; unitPriceCents: number;
  allergens: string[]; notes: string | null;
}
export interface OrderTotals {
  subtotalCents: number; discountCents: number; totalCents: number;
  gstCents: number; exGstCents: number; paidCents: number; balanceCents: number;
}
export interface Order {
  id: string; type: "dine_in" | "takeaway"; tableId: string | null;
  guestName: string; status: string; lines: OrderLine[];
  discount: { type: "percent" | "fixed"; value: number; reason: string | null } | null;
  payments: { method: string; amountCents: number; at: string }[];
  createdAt: string; updatedAt: string; totals: OrderTotals;
}

export interface KitchenTicket {
  id: string; orderId: string; tableLabel: string;
  priority: "normal" | "high" | "rush";
  status: "queued" | "preparing" | "ready" | "served" | "cancelled";
  items: { menuItemId: string; name: string; qty: number; station: string; prepMinutes: number; notes: string | null }[];
  queuedAt: string; dueAt: string; waitMinutes: number; slaBreached: boolean;
}

export interface Ingredient {
  id: string; name: string; unit: string; stockQty: number;
  lowThreshold: number; lowStock: boolean;
}

export interface Shift {
  id: string; staffId: string; staffName: string | null; date: string;
  startsAt: string; endsAt: string; role: Role; status: string;
}

export interface Dashboard {
  date: string; currency: string; covers: number;
  reservations: { total: number; confirmed: number; waitlisted: number; completed: number; noShows: number; cancelled: number };
  noShowRatePercent: number | null;
  revenueCents: number; gstCents: number; exGstCents: number;
  paidOrders: number; averageSpendCents: number | null; openOrders: number;
  tableTurnover: number | null;
  floor: { tables: number; byStatus: Record<string, number>; seatsTotal: number; seatsOccupied: number };
  kitchen: { tickets: number; open: number; breached: number; slaMetPercent: number | null; avgPrepMinutes: number | null };
  lowStock: { id: string; name: string; stockQty: number; unit: string }[];
  note: string;
}

export interface Page<T> {
  data: T[];
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
}
