import type { DatabaseSync } from "node:sqlite";

export function bookTickets(
  db: DatabaseSync,
  userId: number,
  eventId: number,
  quantity: number,
): { id: number; status: "confirmed" } {
  if (!Number.isSafeInteger(quantity) || quantity < 1) {
    throw new Error("Quantity must be a positive integer");
  }
  if(quantity > 5){
    throw new Error("Tickets are limited to 5 only");
  }


  db.exec("BEGIN IMMEDIATE");
  try {
    const event = db
      .prepare("SELECT ticket_price_cents, starts_at FROM events WHERE id = ?")
      .get(eventId) as { ticket_price_cents: number; starts_at: string } | undefined;

    if (!event) {
      throw new Error("Event not found");
    }


    if (Date.parse(event.starts_at) <= Date.now()) {
      throw new Error("Event has already started");
    }


    const update = db
      .prepare(
        "UPDATE events SET seats_remaining = seats_remaining - ? WHERE id = ? AND seats_remaining >= ?",
      )
      .run(quantity, eventId, quantity);

    if (Number(update.changes) === 0) {
      throw new Error("Not enough seats available");
    }

    const booking = db
      .prepare(
        "INSERT INTO bookings (user_id, event_id, quantity, total_price_cents, status, booked_at) VALUES (?, ?, ?, ?, ?, ?)",
      )
      .run(
        userId,
        eventId,
        quantity,
        event.ticket_price_cents * quantity,
        "confirmed",
        new Date().toISOString(),
      );

    db.exec("COMMIT");
    return { id: Number(booking.lastInsertRowid), status: "confirmed" };
  } catch (error) {
    if (db.isTransaction) {
      db.exec("ROLLBACK");
    }
    throw error;
  }
}
