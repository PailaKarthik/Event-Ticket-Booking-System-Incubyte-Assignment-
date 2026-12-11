import type { DatabaseSync } from "node:sqlite";

export function cancelBooking(
  db: DatabaseSync,
  userId: number,
  bookingId: number,
): { id: number; status: "cancelled" } {
  // compare both users are same
  const booking = db
    .prepare(
      "SELECT user_id, event_id, quantity, status FROM bookings WHERE  id = ? AND user_id =?",
    )
    .get(bookingId, userId) as
    | { user_id: number; event_id: number; quantity: number; status: string }
    | undefined;
  if (!booking) {
    throw new Error(
      "Booking not found or user does not have permission to cancel this booking",
    );
  }

  if (booking.status === "cancelled") {
    throw new Error("Booking is already cancelled");
  }

  db.exec("BEGIN IMMEDIATE");
  try {
    // update booking status to cancelled
    db.prepare("UPDATE bookings SET status = 'cancelled' WHERE id = ?").run(
      bookingId,
    );
    db.prepare(
      "UPDATE events SET seats_remaining = seats_remaining + ? WHERE id = ?",
    ).run(booking.quantity, booking.event_id);

    db.exec("COMMIT");
    return { id: bookingId, status: "cancelled" };
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
