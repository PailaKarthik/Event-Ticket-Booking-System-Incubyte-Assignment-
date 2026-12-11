import type { DatabaseSync } from "node:sqlite";

export function bookTickets(
  db: DatabaseSync,
  userId: number,
  eventId: number,
  quantity: number,
): { id: number; status: "confirmed" } {

  if (quantity <= 0) {
    throw new Error("Quantity must be greater than 0");
  }

  const event = db
    .prepare(
      `SELECT seats_remaining, ticket_price_cents FROM events WHERE id = ?`,
    )
    .get(eventId) as
    | { seats_remaining: number; ticket_price_cents: number }
    | undefined;
    
  if (!event) {
    throw new Error("Event not found");
  }

  if (event.seats_remaining < quantity) {
    throw new Error("Not enough seats available");
  }

  const totalPriceCents = event.ticket_price_cents * quantity;
  db.prepare(
    `UPDATE events SET seats_remaining = seats_remaining - ? WHERE id = ?`,
  ).run(quantity, eventId);
  
  db.prepare(
    `
        INSERT INTO bookings (user_id, event_id, quantity, total_price_cents, status)
        VALUES (?, ?, ?, ?, ?)
    `,
  ).run(userId, eventId, quantity, totalPriceCents, "confirmed");



  return {
    id: db.prepare(`SELECT last_insert_rowid() as id`).get()!.id as number,
    status: "confirmed",
  };
}
