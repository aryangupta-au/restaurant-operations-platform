import { useEffect, useState } from "react";
import { api, getToken, setToken } from "./api/client";
import type { User } from "./types";
import { Layout, type View } from "./components/Layout";
import { LoginPage } from "./pages/LoginPage";
import {
  DashboardPage, FloorPage, KitchenPage, MenuPage,
  OrdersPage, ReservationsPage, StaffStockPage,
} from "./pages/pages";

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [view, setView] = useState<View>("dashboard");
  const [checking, setChecking] = useState(Boolean(getToken()));

  useEffect(() => {
    if (!getToken()) return;
    api.me().then(setUser).catch(() => setToken(null)).finally(() => setChecking(false));
  }, []);

  if (checking) return <p className="empty" style={{ padding: 24 }}>Loading…</p>;
  if (!user) return <LoginPage onLogin={setUser} />;

  async function logout() {
    try { await api.logout(); } catch { /* token is dropped either way */ }
    setToken(null);
    setUser(null);
  }

  return (
    <Layout user={user} view={view} onNavigate={setView} onLogout={logout}>
      {view === "dashboard" && <DashboardPage />}
      {view === "floor" && <FloorPage />}
      {view === "reservations" && <ReservationsPage />}
      {view === "menu" && <MenuPage />}
      {view === "orders" && <OrdersPage />}
      {view === "kitchen" && <KitchenPage />}
      {view === "staff" && <StaffStockPage />}
    </Layout>
  );
}
