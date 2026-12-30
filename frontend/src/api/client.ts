import type {
  Dashboard, Ingredient, KitchenTicket, MenuCategory, MenuItem, Order,
  Page, Reservation, RestaurantTable, Shift, User,
} from "../types";

const TOKEN_KEY = "restaurant-ops-token";
export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (t: string | null) =>
  t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY);

export class ApiClientError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const res = await fetch(path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiClientError(res.status, body?.error?.code ?? "UNKNOWN",
      body?.error?.message ?? `Request failed (${res.status})`);
  }
  return body as T;
}
const post = <T>(path: string, data: unknown = {}) =>
  request<T>(path, { method: "POST", body: JSON.stringify(data) });

export const api = {
  login: (email: string, password: string) =>
    post<{ token: string; user: User }>("/api/auth/login", { email, password }),
  me: () => request<User>("/api/auth/me"),
  logout: () => post("/api/auth/logout"),

  dashboard: () => request<Dashboard>("/api/reports/dashboard"),
  tables: () => request<Page<RestaurantTable>>("/api/tables?pageSize=100"),
  transitionTable: (id: string, status: string) =>
    post<RestaurantTable>(`/api/tables/${id}/transition`, { status }),

  reservations: (date?: string) =>
    request<Page<Reservation>>(`/api/reservations?pageSize=100${date ? `&date=${date}` : ""}`),
  createReservation: (data: unknown) => post<Reservation>("/api/reservations", data),
  reservationAction: (id: string, action: "seat" | "complete" | "cancel" | "no-show") =>
    post(`/api/reservations/${id}/${action}`),

  categories: () => request<{ data: MenuCategory[] }>("/api/menu/categories"),
  menuItems: (excludeAllergen?: string) =>
    request<Page<MenuItem>>(`/api/menu/items?pageSize=100${excludeAllergen ? `&excludeAllergen=${excludeAllergen}` : ""}`),
  updateMenuItem: (id: string, data: unknown) =>
    request<MenuItem>(`/api/menu/items/${id}`, { method: "PATCH", body: JSON.stringify(data) }),

  orders: () => request<Page<Order>>("/api/orders?pageSize=100"),
  createOrder: (data: unknown) => post<Order>("/api/orders", data),
  transitionOrder: (id: string, status: string, priority?: string) =>
    post<Order>(`/api/orders/${id}/transition`, { status, priority }),
  payOrder: (id: string, method: string, amountCents: number) =>
    post<Order>(`/api/orders/${id}/pay`, { method, amountCents }),
  splitEqual: (id: string, parts: number) =>
    post<{ shares: { label: string; amountCents: number }[] }>(`/api/orders/${id}/split/equal`, { parts }),

  kitchenQueue: () => request<{ data: KitchenTicket[] }>("/api/kitchen/queue"),
  transitionTicket: (id: string, status: string) =>
    post<KitchenTicket>(`/api/kitchen/tickets/${id}/transition`, { status }),
  setTicketPriority: (id: string, priority: string) =>
    post<KitchenTicket>(`/api/kitchen/tickets/${id}/priority`, { priority }),

  inventory: () => request<{ data: Ingredient[] }>("/api/inventory"),
  adjustInventory: (ingredientId: string, delta: number, reason: string) =>
    post<Ingredient>("/api/inventory/adjust", { ingredientId, delta, reason }),

  staff: () => request<{ data: User[] }>("/api/staff"),
  shifts: () => request<{ data: Shift[] }>("/api/shifts"),
};

export const aud = (cents: number) => `A$${(cents / 100).toFixed(2)}`;
