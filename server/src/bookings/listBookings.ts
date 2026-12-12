import type { DatabaseSync } from "node:sqlite";

export function listBookings(db: DatabaseSync, userId: number) {
  return db.prepare(`
    SELECT bookings.id, bookings.event_id AS eventId, events.name AS eventName,
           events.starts_at AS eventStartsAt, events.venue AS eventVenue,
           bookings.quantity, bookings.total_price_cents AS totalPriceCents,
           bookings.status, bookings.booked_at AS bookedAt
    FROM bookings
    JOIN events ON events.id = bookings.event_id
    WHERE bookings.user_id = ?
    ORDER BY bookings.booked_at DESC, bookings.id DESC
  `).all(userId);
}
