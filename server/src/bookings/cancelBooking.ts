import type { DatabaseSync } from "node:sqlite";

export function cancelBooking(
  db: DatabaseSync,
  userId: number,
  bookingId: number,
): { id: number; status: "cancelled" } {
  db.exec("BEGIN IMMEDIATE");
  try {
    const booking = db
      .prepare(
        "SELECT user_id, event_id, quantity, status FROM bookings WHERE id = ?",
      )
      .get(bookingId) as
      | { user_id: number; event_id: number; quantity: number; status: string }
      | undefined;
    if (!booking) {
      throw new Error("Booking not found");
    }

    if (booking.user_id !== userId) {
      throw new Error(
        "Booking not found or user does not have permission to cancel this booking",
      );
    }

    const event = db
      .prepare("SELECT starts_at FROM events WHERE id = ?")
      .get(booking.event_id) as { starts_at: string } | undefined;

    if (!event) {
      throw new Error("Event not found");
    }

    if (Date.parse(event.starts_at) <= Date.now()) {
      throw new Error("Event has already started, cannot cancel booking");
    }

    if (booking.status === "cancelled") {
      throw new Error("Booking is already cancelled");
    }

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
