import type { DatabaseSync } from "node:sqlite";

type EventFilters = {
  name?: string;
  venue?: string;
  category?: string;
  from?: string;
  to?: string;
  minPriceCents?: number;
  maxPriceCents?: number;
};

function readDate(value: string, endOfDay = false): string | null {
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
  if (!dateOnly && !/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/i.test(value)) return null;

  const calendarDate = value.slice(0, 10);
  const calendarTime = Date.parse(calendarDate);
  if (!Number.isFinite(calendarTime) || new Date(calendarTime).toISOString().slice(0, 10) !== calendarDate) return null;

  const time = dateOnly
    ? calendarTime + (endOfDay ? 86_399_999 : 0)
    : Date.parse(value);

  return Number.isFinite(time) ? new Date(time).toISOString() : null;
}

export function readEventFilters(query: Record<string, unknown>): EventFilters | null {
  const filters: EventFilters = {};

  for (const field of ["name", "venue", "category"] as const) {
    const value = query[field];
    if (value === undefined) continue;
    if (typeof value !== "string") return null;
    const text = value.trim();
    if (text) filters[field] = text;
  }

  for (const field of ["from", "to"] as const) {
    const value = query[field];
    if (value === undefined) continue;
    if (typeof value !== "string") return null;
    const date = readDate(value.trim(), field === "to");
    if (!date) return null;
    filters[field] = date;
  }

  for (const field of ["minPriceCents", "maxPriceCents"] as const) {
    const value = query[field];
    if (value === undefined) continue;
    if (typeof value !== "string" || !/^\d+$/.test(value)) return null;
    const price = Number(value);
    if (!Number.isSafeInteger(price)) return null;
    filters[field] = price;
  }

  if (filters.from !== undefined && filters.to !== undefined && filters.from > filters.to) return null;
  if (filters.minPriceCents !== undefined && filters.maxPriceCents !== undefined &&
      filters.minPriceCents > filters.maxPriceCents) return null;

  return filters;
}

export function findEvents(db: DatabaseSync, filters: EventFilters = {}) {
  const conditions = ["starts_at > ?"];
  const values: (string | number)[] = [new Date().toISOString()];

  if (filters.name !== undefined) {
    conditions.push("instr(lower(name), lower(?)) > 0");
    values.push(filters.name);
  }
  if (filters.venue !== undefined) {
    conditions.push("instr(lower(venue), lower(?)) > 0");
    values.push(filters.venue);
  }
  if (filters.category !== undefined) {
    conditions.push("lower(category) = lower(?)");
    values.push(filters.category);
  }
  if (filters.from !== undefined) {
    conditions.push("starts_at >= ?");
    values.push(filters.from);
  }
  if (filters.to !== undefined) {
    conditions.push("starts_at <= ?");
    values.push(filters.to);
  }
  if (filters.minPriceCents !== undefined) {
    conditions.push("ticket_price_cents >= ?");
    values.push(filters.minPriceCents);
  }
  if (filters.maxPriceCents !== undefined) {
    conditions.push("ticket_price_cents <= ?");
    values.push(filters.maxPriceCents);
  }

  return db.prepare(`
    SELECT id, code, name, venue, category, starts_at AS startsAt,
           ticket_price_cents AS priceCents, seats_remaining AS seats
    FROM events
    WHERE ${conditions.join(" AND ")}
    ORDER BY starts_at, id
  `).all(...values);
}
