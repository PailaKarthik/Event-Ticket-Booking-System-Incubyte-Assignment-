import type { DatabaseSync } from "node:sqlite";

export type EventDetails = {
  code: string;
  name: string;
  venue: string;
  category: string;
  startsAt: string;
  priceCents: number;
};

export type EventInput = EventDetails & { seats: number };

function readText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  return value.trim() || null;
}

export function readEventDetails(body: unknown): EventDetails | null {
  if (typeof body !== "object" || body === null) return null;
  const input = body as Record<string, unknown>;
  const code = readText(input.code);
  const name = readText(input.name);
  const venue = readText(input.venue);
  const category = readText(input.category);
  const startsAt = readText(input.startsAt);
  const { priceCents } = input;

  if (!code || !name || !venue || !category || !startsAt) return null;
  if (!/(?:Z|[+-]\d{2}:\d{2})$/i.test(startsAt)) return null;
  const startTime = Date.parse(startsAt);
  if (!Number.isFinite(startTime)) return null;
  if (typeof priceCents !== "number" || !Number.isSafeInteger(priceCents) || priceCents < 0) return null;

  return { code: code.toUpperCase(), name, venue, category, startsAt: new Date(startTime).toISOString(), priceCents };
}

export function readEventInput(body: unknown): EventInput | null {
  const details = readEventDetails(body);
  if (!details) return null;
  const { seats } = body as Record<string, unknown>;
  if (typeof seats !== "number" || !Number.isSafeInteger(seats) || seats < 0) return null;
  return { ...details, seats };
}

export function createEvent(db: DatabaseSync, event: EventInput): (EventInput & { id: number }) | null {
  const result = db.prepare(
    "INSERT INTO events (code, name, venue, category, starts_at, ticket_price_cents, seats_remaining) " +
    "VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(code) DO NOTHING",
  ).run(event.code, event.name, event.venue, event.category, event.startsAt, event.priceCents, event.seats);

  return result.changes === 0 ? null : { ...event, id: Number(result.lastInsertRowid) };
}
