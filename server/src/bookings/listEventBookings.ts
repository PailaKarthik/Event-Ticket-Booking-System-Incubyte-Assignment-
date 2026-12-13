import type { DatabaseSync } from "node:sqlite";

export function listEventBookings(db: DatabaseSync, eventId: number) {
  if (!db.prepare("SELECT 1 FROM events WHERE id = ?").get(eventId)) return null;

  return db.prepare(`
    SELECT bookings.id, users.email AS customerEmail, bookings.quantity,
           bookings.total_price_cents AS totalPriceCents, bookings.status, bookings.booked_at AS bookedAt
    FROM bookings
    JOIN users ON users.id = bookings.user_id
    WHERE bookings.event_id = ?
    ORDER BY bookings.booked_at DESC, bookings.id DESC
  `).all(eventId);
}
