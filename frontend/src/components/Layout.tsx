import type { ReactNode } from "react";
import type { User } from "../types";

export type View = "dashboard" | "floor" | "reservations" | "menu" | "orders" | "kitchen" | "staff";

const NAV: { id: View; label: string }[] = [
  { id: "dashboard", label: "Dashboard" },
  { id: "floor", label: "Floor plan" },
  { id: "reservations", label: "Reservations" },
  { id: "menu", label: "Menu" },
  { id: "orders", label: "Orders" },
  { id: "kitchen", label: "Kitchen" },
  { id: "staff", label: "Staff & stock" },
];

export function Layout({ user, view, onNavigate, onLogout, children }: {
  user: User; view: View; onNavigate: (v: View) => void;
  onLogout: () => void; children: ReactNode;
}) {
  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <strong>Wattle &amp; Vine</strong>
          <span>Restaurant operations (sample)</span>
        </div>
        <nav>
          {NAV.map((item) => (
            <button key={item.id} className={view === item.id ? "nav active" : "nav"}
              onClick={() => onNavigate(item.id)}>
              {item.label}
            </button>
          ))}
        </nav>
        <div className="sidebar-foot">
          <div>{user.name}</div>
          <div className="muted">{user.role}</div>
          <button className="link" onClick={onLogout}>Sign out</button>
        </div>
      </aside>
      <main className="main">{children}</main>
    </div>
  );
}
