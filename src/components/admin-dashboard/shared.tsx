import type { ReactNode } from "react";
import { AlertTriangle, ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { cn } from "@/lib/utils";

export const pct = (value: number | null) => (value === null ? "Not enough data" : `${Math.round(value * 100)}%`);
export const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

export function shortDay(day: string) {
  const [, month, date] = day.split("-");
  return `${Number(date)}/${Number(month)}`;
}

export function hourLabel(hour: number) {
  if (hour === 0) return "12am";
  if (hour === 12) return "12pm";
  return hour < 12 ? `${hour}am` : `${hour - 12}pm`;
}

export function Panel({
  title,
  note,
  action,
  children,
  className,
}: {
  title: string;
  note?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("min-w-0 rounded-2xl border bg-card p-5", className)}>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <div className="min-w-0">
          <h2 className="font-sans text-base font-semibold">{title}</h2>
          {note && <p className="mt-1 text-xs text-muted-foreground">{note}</p>}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

export function Kpi({
  label,
  value,
  sub,
  change,
  onOpen,
}: {
  label: string;
  value: string;
  sub: ReactNode;
  change?: number | null;
  onOpen?: () => void;
}) {
  const body = (
    <>
      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className="mt-3 text-2xl font-semibold tracking-tight tabular-nums">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">
        {change !== null && change !== undefined && (
          <span className="font-semibold text-foreground">
            {change > 0 ? "+" : ""}
            {change}% vs previous period ·{" "}
          </span>
        )}
        {sub}
      </p>
      {onOpen && <p className="mt-2 text-xs font-medium text-primary">View breakdown</p>}
    </>
  );
  const className = "min-w-0 rounded-2xl border bg-card p-5 text-left shadow-sm";
  return onOpen ? (
    <button
      type="button"
      onClick={onOpen}
      className={cn(className, "transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-ring")}
    >
      {body}
    </button>
  ) : (
    <div className={className}>{body}</div>
  );
}

export function Warnings({ items }: { items: readonly string[] }) {
  if (items.length === 0) return null;
  return (
    <div role="status" className="rounded-2xl border border-warning bg-warning/15 p-4 text-sm">
      <p className="flex items-center gap-2 font-semibold">
        <AlertTriangle className="size-4 shrink-0" /> Some data could not be loaded
      </p>
      <ul className="mt-2 list-disc space-y-1 pl-6">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

export function Pill({ tone, children }: { tone: "good" | "warn" | "bad" | "strong" | "plain"; children: ReactNode }) {
  const tones = {
    good: "bg-success/15 text-success",
    warn: "bg-warning/25 text-foreground",
    bad: "bg-destructive/10 text-destructive",
    strong: "bg-destructive text-destructive-foreground",
    plain: "bg-muted text-muted-foreground",
  };
  return (
    <span className={cn("inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold", tones[tone])}>
      {children}
    </span>
  );
}

export type Sort<K extends string> = { key: K; direction: "asc" | "desc" };

/** A column heading that sorts the table; the first click on a column sorts high to low. */
export function SortHead<K extends string>({
  column,
  label,
  sort,
  onSort,
  align = "right",
}: {
  column: K;
  label: string;
  sort: Sort<K>;
  onSort: (next: Sort<K>) => void;
  align?: "left" | "right";
}) {
  const active = sort.key === column;
  const Icon = !active ? ArrowUpDown : sort.direction === "asc" ? ArrowUp : ArrowDown;
  return (
    <th
      scope="col"
      aria-sort={active ? (sort.direction === "asc" ? "ascending" : "descending") : "none"}
      className={cn("px-3 py-2 font-semibold", align === "right" ? "text-right" : "text-left")}
    >
      <button
        type="button"
        onClick={() =>
          onSort({ key: column, direction: active && sort.direction === "desc" ? "asc" : "desc" })
        }
        className={cn("inline-flex items-center gap-1 hover:text-foreground", active && "text-foreground")}
      >
        {label}
        <Icon className="size-3.5 shrink-0" aria-hidden="true" />
      </button>
    </th>
  );
}

export const th = "px-3 py-2 font-semibold";
export const td = "px-3 py-2.5";
export const tableClass = "w-full min-w-[640px] text-sm";
export const headRow = "border-b text-xs uppercase tracking-wider text-muted-foreground";
