import type { DatabaseSync } from "node:sqlite";

type AdminEvent = { id: number; startsAt: string; ticketsBooked: number; bookingCount: number; bookedValueCents: number };

export function listAdminEvents(db: DatabaseSync, now = Date.now()) {
  const events = db.prepare(`
    SELECT events.id, events.code, events.name, events.venue, events.category,
           events.starts_at AS startsAt, events.ticket_price_cents AS priceCents,
           events.seats_remaining AS seats, COALESCE(totals.ticketsBooked, 0) AS ticketsBooked,
           COALESCE(totals.bookingCount, 0) AS bookingCount,
           COALESCE(totals.bookedValueCents, 0) AS bookedValueCents
    FROM events
    LEFT JOIN (
      SELECT event_id, COUNT(*) AS bookingCount, SUM(quantity) AS ticketsBooked,
             SUM(total_price_cents) AS bookedValueCents
      FROM bookings
      WHERE status = 'confirmed'
      GROUP BY event_id
    ) AS totals ON totals.event_id = events.id
    ORDER BY events.starts_at, events.id
  `).all() as AdminEvent[];

  const upcoming: AdminEvent[] = [];
  const past: AdminEvent[] = [];
  for (const event of events) {
    if (Date.parse(event.startsAt) > now) upcoming.push(event);
    else past.push(event);
  }
  return { upcoming, past: past.reverse() };
}
