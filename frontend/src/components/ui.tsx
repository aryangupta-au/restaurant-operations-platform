import type { ReactNode } from "react";

export function Card({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="card">
      {title && <h2>{title}</h2>}
      {children}
    </section>
  );
}

export function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="stat">
      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
      {hint && <div className="stat-hint">{hint}</div>}
    </div>
  );
}

const STATUS_COLOURS: Record<string, string> = {
  available: "green", confirmed: "green", ready: "green", paid: "green",
  reserved: "amber", waitlisted: "amber", queued: "amber", cleaning: "amber",
  seated: "blue", ordering: "blue", preparing: "blue", open: "blue",
  billing: "purple", served: "teal", completed: "grey",
  cancelled: "red", no_show: "red", out_of_service: "red",
};

export function Badge({ value }: { value: string }) {
  return <span className={`badge badge-${STATUS_COLOURS[value] ?? "grey"}`}>{value.replace(/_/g, " ")}</span>;
}

export function ErrorNote({ message }: { message: string | null }) {
  return message ? <p className="error" role="alert">{message}</p> : null;
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="empty">{children}</p>;
}
