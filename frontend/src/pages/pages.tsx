import { useCallback, useEffect, useState } from "react";
import { api, aud } from "../api/client";
import type {
  Dashboard, Ingredient, KitchenTicket, MenuItem, Order,
  Reservation, RestaurantTable, Shift, User,
} from "../types";
import { Badge, Card, Empty, ErrorNote, Stat } from "../components/ui";

function useLoad<T>(load: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(() => {
    load().then(setData).catch((e) => setError(e instanceof Error ? e.message : "Load failed"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(reload, [reload]);
  return { data, error, reload, setError };
}
const time = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-AU", { hour: "numeric", minute: "2-digit" });

export function DashboardPage() {
  const { data, error } = useLoad<Dashboard>(() => api.dashboard());
  if (error) return <ErrorNote message={error} />;
  if (!data) return <Empty>Loading dashboard…</Empty>;
  return (
    <>
      <h1>Service dashboard — {data.date}</h1>
      <div className="stats">
        <Stat label="Covers seated" value={String(data.covers)} />
        <Stat label="Revenue (GST incl.)" value={aud(data.revenueCents)}
          hint={`GST component ${aud(data.gstCents)}`} />
        <Stat label="Paid orders" value={String(data.paidOrders)}
          hint={data.averageSpendCents ? `Avg spend ${aud(data.averageSpendCents)}` : undefined} />
        <Stat label="No-show rate" value={data.noShowRatePercent === null ? "—" : `${data.noShowRatePercent}%`} />
        <Stat label="Table turnover" value={data.tableTurnover === null ? "—" : String(data.tableTurnover)} />
        <Stat label="Kitchen SLA met" value={data.kitchen.slaMetPercent === null ? "—" : `${data.kitchen.slaMetPercent}%`}
          hint={`${data.kitchen.open} ticket(s) open`} />
      </div>
      <div className="grid-2">
        <Card title="Floor right now">
          <ul className="plain">
            {Object.entries(data.floor.byStatus).map(([status, count]) => (
              <li key={status}><Badge value={status} /> {count} table(s)</li>
            ))}
          </ul>
          <p className="muted">{data.floor.seatsOccupied} of {data.floor.seatsTotal} seats occupied.</p>
        </Card>
        <Card title="Low-stock alerts">
          {data.lowStock.length === 0 ? <Empty>Nothing low.</Empty> : (
            <ul className="plain">
              {data.lowStock.map((i) => <li key={i.id}>{i.name}: {i.stockQty} {i.unit} left</li>)}
            </ul>
          )}
          <p className="muted small">{data.note}</p>
        </Card>
      </div>
    </>
  );
}

const NEXT_TABLE_STATUS: Record<string, string[]> = {
  available: ["seated", "reserved", "out_of_service"],
  reserved: ["seated", "available"],
  seated: ["ordering", "billing", "available"],
  ordering: ["billing", "seated"],
  billing: ["cleaning", "available"],
  cleaning: ["available", "out_of_service"],
  out_of_service: ["available"],
};

export function FloorPage() {
  const { data, error, reload, setError } = useLoad(() => api.tables());
  async function move(table: RestaurantTable, status: string) {
    try { await api.transitionTable(table.id, status); reload(); }
    catch (e) { setError(e instanceof Error ? e.message : "Update failed"); }
  }
  return (
    <>
      <h1>Floor plan</h1>
      <ErrorNote message={error} />
      <div className="floor">
        {(data?.data ?? []).map((t) => (
          <div key={t.id} className={`table-card status-${t.status}`}>
            <strong>{t.label}</strong>
            <span className="muted">{t.zone} · seats {t.capacity}</span>
            <Badge value={t.status} />
            <div className="actions">
              {NEXT_TABLE_STATUS[t.status].map((s) => (
                <button key={s} onClick={() => move(t, s)}>{s.replace(/_/g, " ")}</button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

export function ReservationsPage() {
  const { data, error, reload, setError } = useLoad(() => api.reservations());
  const [guestName, setGuestName] = useState("");
  const [partySize, setPartySize] = useState(2);
  const [startsAt, setStartsAt] = useState("");
  async function create(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api.createReservation({ guestName, partySize, startsAt: new Date(startsAt).toISOString() });
      setGuestName(""); reload();
    } catch (err) { setError(err instanceof Error ? err.message : "Booking failed"); }
  }
  async function act(r: Reservation, action: "seat" | "complete" | "cancel" | "no-show") {
    try { await api.reservationAction(r.id, action); reload(); }
    catch (err) { setError(err instanceof Error ? err.message : "Action failed"); }
  }
  return (
    <>
      <h1>Reservations &amp; waitlist</h1>
      <ErrorNote message={error} />
      <Card title="New booking (auto-assigns the smallest fitting table, else waitlists)">
        <form className="inline-form" onSubmit={create}>
          <input placeholder="Guest name" value={guestName} onChange={(e) => setGuestName(e.target.value)} required />
          <input type="number" min={1} max={30} value={partySize}
            onChange={(e) => setPartySize(Number(e.target.value))} aria-label="Party size" />
          <input type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} required />
          <button className="primary" type="submit">Book</button>
        </form>
      </Card>
      <Card>
        <table className="table">
          <thead><tr><th>Guest</th><th>Party</th><th>When</th><th>Table</th><th>Status</th><th /></tr></thead>
          <tbody>
            {(data?.data ?? []).map((r) => (
              <tr key={r.id}>
                <td>{r.guestName}</td><td>{r.partySize}</td>
                <td>{new Date(r.startsAt).toLocaleString("en-AU")}</td>
                <td>{r.tableId ?? "—"}</td>
                <td><Badge value={r.status} /></td>
                <td className="actions">
                  {r.status === "confirmed" && <>
                    <button onClick={() => act(r, "seat")}>Seat</button>
                    <button onClick={() => act(r, "no-show")}>No-show</button>
                    <button onClick={() => act(r, "cancel")}>Cancel</button>
                  </>}
                  {r.status === "seated" && <button onClick={() => act(r, "complete")}>Complete</button>}
                  {r.status === "waitlisted" && <button onClick={() => act(r, "cancel")}>Remove</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </>
  );
}

const ALLERGENS = ["gluten", "dairy", "egg", "peanut", "tree_nut", "soy", "fish", "shellfish", "sesame", "sulphites"];

export function MenuPage() {
  const [avoid, setAvoid] = useState("");
  const { data, error, reload, setError } = useLoad(() => api.menuItems(avoid || undefined), [avoid]);
  async function toggle(item: MenuItem) {
    try { await api.updateMenuItem(item.id, { available: !item.available }); reload(); }
    catch (e) { setError(e instanceof Error ? e.message : "Update failed"); }
  }
  return (
    <>
      <h1>Menu (prices GST-inclusive)</h1>
      <ErrorNote message={error} />
      <Card title="Guest avoiding an allergen?">
        <div className="actions">
          <button className={!avoid ? "primary" : ""} onClick={() => setAvoid("")}>Show all</button>
          {ALLERGENS.map((a) => (
            <button key={a} className={avoid === a ? "primary" : ""} onClick={() => setAvoid(a)}>
              No {a.replace(/_/g, " ")}
            </button>
          ))}
        </div>
        <p className="muted small">Allergen flags are a labelling aid — always confirm with the guest and kitchen.</p>
      </Card>
      <div className="grid-2">
        {(data?.data ?? []).map((item) => (
          <Card key={item.id}>
            <div className="row-between">
              <strong>{item.name}</strong><span>{aud(item.priceCents)}</span>
            </div>
            <p className="muted">{item.description}</p>
            <p className="small">
              {item.station} · {item.prepMinutes} min
              {item.allergens.length > 0 && <> · contains {item.allergens.join(", ")}</>}
            </p>
            <button onClick={() => toggle(item)}>
              {item.available ? "86 it (mark unavailable)" : "Back on menu"}
            </button>
          </Card>
        ))}
      </div>
    </>
  );
}

export function OrdersPage() {
  const { data, error, reload, setError } = useLoad(() => api.orders());
  const [split, setSplit] = useState<string | null>(null);
  async function act(fn: () => Promise<unknown>) {
    try { await fn(); reload(); }
    catch (e) { setError(e instanceof Error ? e.message : "Action failed"); }
  }
  async function showSplit(order: Order) {
    try {
      const r = await api.splitEqual(order.id, 2);
      setSplit(`${order.id} split 2 ways: ${r.shares.map((s) => aud(s.amountCents)).join(" + ")}`);
    } catch (e) { setError(e instanceof Error ? e.message : "Split failed"); }
  }
  return (
    <>
      <h1>Orders</h1>
      <ErrorNote message={error} />
      {split && <p className="notice">{split}</p>}
      {(data?.data ?? []).map((order) => (
        <Card key={order.id}>
          <div className="row-between">
            <strong>{order.id} · {order.type.replace(/_/g, " ")} · {order.guestName}</strong>
            <Badge value={order.status} />
          </div>
          <ul className="plain">
            {order.lines.map((l, i) => (
              <li key={i}>{l.qty} × {l.name} — {aud(l.qty * l.unitPriceCents)}
                {l.notes && <span className="muted"> ({l.notes})</span>}</li>
            ))}
          </ul>
          <p className="small">
            Total {aud(order.totals.totalCents)} (incl. GST {aud(order.totals.gstCents)})
            {order.totals.discountCents > 0 && <> · discount −{aud(order.totals.discountCents)}</>}
            {" "}· balance {aud(order.totals.balanceCents)}
          </p>
          <div className="actions">
            {order.status === "open" && (
              <button className="primary" onClick={() => act(() => api.transitionOrder(order.id, "sent_to_kitchen"))}>
                Fire to kitchen
              </button>
            )}
            {order.status === "served" && (
              <button onClick={() => act(() => api.transitionOrder(order.id, "billed"))}>Bill</button>
            )}
            {["served", "billed"].includes(order.status) && (
              <button className="primary"
                onClick={() => act(() => api.payOrder(order.id, "card", order.totals.balanceCents))}>
                Pay balance by card
              </button>
            )}
            {!["paid", "cancelled"].includes(order.status) && (
              <button onClick={() => showSplit(order)}>Split 2 ways</button>
            )}
          </div>
        </Card>
      ))}
    </>
  );
}

const NEXT_TICKET: Record<string, string | null> = {
  queued: "preparing", preparing: "ready", ready: "served", served: null, cancelled: null,
};

export function KitchenPage() {
  const { data, error, reload, setError } = useLoad(() => api.kitchenQueue());
  async function act(fn: () => Promise<unknown>) {
    try { await fn(); reload(); }
    catch (e) { setError(e instanceof Error ? e.message : "Action failed"); }
  }
  return (
    <>
      <h1>Kitchen queue</h1>
      <ErrorNote message={error} />
      {(data?.data ?? []).length === 0 && <Empty>No open tickets. Fire an order to see one here.</Empty>}
      <div className="grid-2">
        {(data?.data ?? []).map((t: KitchenTicket) => (
          <Card key={t.id}>
            <div className="row-between">
              <strong>{t.id} · Table {t.tableLabel}</strong>
              <Badge value={t.status} />
            </div>
            <p className="small">
              Priority {t.priority} · queued {time(t.queuedAt)} · due {time(t.dueAt)}
              {" "}· waiting {t.waitMinutes} min
              {t.slaBreached && <strong className="danger"> · SLA breached</strong>}
            </p>
            <ul className="plain">
              {t.items.map((i) => (
                <li key={i.menuItemId}>{i.qty} × {i.name} <span className="muted">({i.station})</span>
                  {i.notes && <span className="muted"> — {i.notes}</span>}</li>
              ))}
            </ul>
            <div className="actions">
              {NEXT_TICKET[t.status] && (
                <button className="primary"
                  onClick={() => act(() => api.transitionTicket(t.id, NEXT_TICKET[t.status]!))}>
                  Mark {NEXT_TICKET[t.status]}
                </button>
              )}
              {t.priority !== "rush" && t.status === "queued" && (
                <button onClick={() => act(() => api.setTicketPriority(t.id, "rush"))}>Rush</button>
              )}
            </div>
          </Card>
        ))}
      </div>
    </>
  );
}

export function StaffStockPage() {
  const staff = useLoad(() => api.staff());
  const shifts = useLoad(() => api.shifts());
  const stock = useLoad(() => api.inventory());
  const error = staff.error ?? shifts.error ?? stock.error;
  return (
    <>
      <h1>Staff, shifts &amp; stock</h1>
      <ErrorNote message={error} />
      <div className="grid-2">
        <Card title="Team">
          <ul className="plain">
            {(staff.data?.data ?? []).map((u: User) => (
              <li key={u.id}>{u.name} <span className="muted">— {u.role}{u.active ? "" : " (inactive)"}</span></li>
            ))}
          </ul>
          <h3>Shifts</h3>
          <ul className="plain">
            {(shifts.data?.data ?? []).map((s: Shift) => (
              <li key={s.id}>{s.staffName} · {s.date} {time(s.startsAt)}–{time(s.endsAt)} <Badge value={s.status} /></li>
            ))}
          </ul>
        </Card>
        <Card title="Ingredient stock">
          <ul className="plain">
            {(stock.data?.data ?? []).map((i: Ingredient) => (
              <li key={i.id} className={i.lowStock ? "danger" : ""}>
                {i.name}: {i.stockQty} {i.unit}{i.lowStock ? " — low, reorder" : ""}
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
