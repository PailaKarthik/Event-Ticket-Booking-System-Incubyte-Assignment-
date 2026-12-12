import type { DatabaseSync } from "node:sqlite";
import type { EventDetails, EventInput } from "./createEvent.ts";

const eventColumns = "id, code, name, venue, category, starts_at AS startsAt, ticket_price_cents AS priceCents, seats_remaining AS seats";

type EventRecord = EventInput & { id: number };
type EventChange =
  | { status: "updated"; event: EventRecord }
  | { status: "missing" }
  | { status: "conflict" };

function eventExists(db: DatabaseSync, eventId: number) {
  return db.prepare("SELECT 1 FROM events WHERE id = ?").get(eventId) !== undefined;
}

export function updateEvent(db: DatabaseSync, eventId: number, details: EventDetails): EventChange {
  const { code, name, venue, category, startsAt, priceCents } = details;
  const event = db.prepare(`
    UPDATE events
    SET code = ?, name = ?, venue = ?, category = ?, starts_at = ?, ticket_price_cents = ?
    WHERE id = ? AND NOT EXISTS (SELECT 1 FROM events WHERE code = ? AND id <> ?)
    RETURNING ${eventColumns}
  `).get(code, name, venue, category, startsAt, priceCents, eventId, code, eventId) as EventRecord | undefined;

  if (event) return { status: "updated", event };
  return { status: eventExists(db, eventId) ? "conflict" : "missing" };
}

export function deleteEvent(db: DatabaseSync, eventId: number): "deleted" | "missing" | "conflict" {
  const result = db.prepare(`
    DELETE FROM events
    WHERE id = ? AND NOT EXISTS (SELECT 1 FROM bookings WHERE event_id = ?)
  `).run(eventId, eventId);

  if (result.changes !== 0) return "deleted";
  return eventExists(db, eventId) ? "conflict" : "missing";
}

export function addEventSeats(db: DatabaseSync, eventId: number, seats: number): EventChange {
  const event = db.prepare(`
    UPDATE events
    SET seats_remaining = seats_remaining + ?
    WHERE id = ? AND seats_remaining <= ?
    RETURNING ${eventColumns}
  `).get(seats, eventId, Number.MAX_SAFE_INTEGER - seats) as EventRecord | undefined;

  if (event) return { status: "updated", event };
  return { status: eventExists(db, eventId) ? "conflict" : "missing" };
}
