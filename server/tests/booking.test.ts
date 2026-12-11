import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { expect, test } from "vitest";
import { bookTickets } from "../src/bookings/bookTickets.js";
import { cancelBooking } from "../src/bookings/cancelBooking.js";

function withBookingDatabase(
  run: (db: DatabaseSync, userId: number, eventId: number) => void,
) {
  const directory = mkdtempSync(join(tmpdir(), "ticket-booking-"));
  const filename = join(directory, "booking.sqlite");

  try {
    const db = new DatabaseSync(filename);
    try {
      db.exec(`
        CREATE TABLE users (
          id INTEGER PRIMARY KEY
        );
        CREATE TABLE events (
          id INTEGER PRIMARY KEY,
          starts_at TEXT NOT NULL,
          seats_remaining INTEGER NOT NULL,
          ticket_price_cents INTEGER NOT NULL
        );
        CREATE TABLE bookings (
          id INTEGER PRIMARY KEY,
          user_id INTEGER NOT NULL REFERENCES users(id),
          event_id INTEGER NOT NULL REFERENCES events(id),
          quantity INTEGER NOT NULL,
          total_price_cents INTEGER NOT NULL,
          status TEXT NOT NULL,
          booked_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
      `);

      const userId = 1;
      const eventId = 10;
      const tomorrow = new Date(Date.now() + 86_400_000).toISOString();

      db.prepare("INSERT INTO users (id) VALUES (?)").run(userId);
      db.prepare(
        `
        INSERT INTO events (id, starts_at, seats_remaining, ticket_price_cents)
        VALUES (?, ?, ?, ?)
      `,
      ).run(eventId, tomorrow, 5, 1500);

      run(db, userId, eventId);
    } finally {
      db.close();
    }
  } finally {
    rmSync(directory, { recursive: true });
  }
}

test("booking 2 of 5 seats saves a confirmed booking and leaves 3 seats", () => {
  withBookingDatabase((db, userId, eventId) => {
    const booking = bookTickets(db, userId, eventId, 2);

    expect(booking.status).toBe("confirmed");
    expect(
      db
        .prepare(
          `
      SELECT id, user_id, event_id, quantity, total_price_cents, status
      FROM bookings
    `,
        )
        .all(),
    ).toEqual([
      {
        id: booking.id,
        user_id: userId,
        event_id: eventId,
        quantity: 2,
        total_price_cents: 3000,
        status: "confirmed",
      },
    ]);

    expect(
      db
        .prepare(
          `
      SELECT seats_remaining FROM events WHERE id = ?
    `,
        )
        .get(eventId),
    ).toEqual({ seats_remaining: 3 });
  });
});

test("a failed booking insert restores the seats and saves no booking", () => {
  withBookingDatabase((db, userId, eventId) => {
    db.exec(`
      CREATE TRIGGER fail_booking_insert
      BEFORE INSERT ON bookings
      BEGIN
        SELECT RAISE(ABORT, 'Simulated booking insert failure');
      END;
    `);

    expect(() => bookTickets(db, userId, eventId, 2)).toThrow(
      "Simulated booking insert failure",
    );
    expect(db.prepare("SELECT id FROM bookings").all()).toEqual([]);
    expect(
      db
        .prepare("SELECT seats_remaining FROM events WHERE id = ?")
        .get(eventId),
    ).toEqual({ seats_remaining: 5 });
  });
});

test("booking using fractional tickets throws an error and doesn't change the database", () => {
  withBookingDatabase((db, userId, eventId) => {
    expect(() => bookTickets(db, userId, eventId, 2.5)).toThrow(
      "Quantity must be a positive integer",
    );
    expect(db.prepare("SELECT id FROM bookings").all()).toEqual([]);
    expect(
      db
        .prepare("SELECT seats_remaining FROM events WHERE id = ?")
        .get(eventId),
    ).toEqual({ seats_remaining: 5 });
  });
});

test("helper accepting the start time of the event as a Date object", () => {
  withBookingDatabase((db, userId, eventId) => {
    const booking = bookTickets(db, userId, eventId, 1);

    expect(booking.status).toBe("confirmed");
    expect(
      db
        .prepare(
          `
      SELECT id, user_id, event_id, quantity, total_price_cents, status
      FROM bookings
    `,
        )
        .all(),
    ).toEqual([
      {
        id: booking.id,
        user_id: userId,
        event_id: eventId,
        quantity: 1,
        total_price_cents: 1500,
        status: "confirmed",
      },
    ]);

    expect(
      db
        .prepare(
          `
      SELECT seats_remaining FROM events WHERE id = ?
    `,
        )
        .get(eventId),
    ).toEqual({ seats_remaining: 4 });
  });
});

test("checking booked_at timestamp is set correctly", () => {
  withBookingDatabase((db, userId, eventId) => {
    const booking = bookTickets(db, userId, eventId, 1);

    const bookedAt = db
      .prepare(`SELECT booked_at FROM bookings WHERE id = ?`)
      .get(booking.id)!.booked_at;

    if (typeof bookedAt !== "string") {
      throw new Error("Expected booked_at to be a string");
    }

    const bookedAtDate = new Date(bookedAt);
    const now = new Date();

    // Check that the booked_at timestamp is within a reasonable range (e.g., within the last 5 seconds)
    expect(Math.abs(now.getTime() - bookedAtDate.getTime())).toBeLessThan(5000);
  });
});

test("cancelling a booking restores the seats and updates the booking status", () => {
  withBookingDatabase((db, userId, eventId) => {
    const booking = bookTickets(db, userId, eventId, 2);

    cancelBooking(db, userId, booking.id);
    const savedBooking = db
      .prepare("SELECT status FROM bookings WHERE id = ?")
      .get(booking.id);
    expect(savedBooking?.status).toBe("cancelled");

    const event = db
      .prepare("SELECT seats_remaining FROM events WHERE id = ?")
      .get(eventId);
    expect(event?.seats_remaining).toBe(5);
  });
});

test("rejects cancellation after the event starts", () => {
  withBookingDatabase((db, userId, eventId) => {
    const booking = bookTickets(db, userId, eventId, 2);

    // Manually set the event's start time to a past date
    db.prepare("UPDATE events SET starts_at = ? WHERE id = ?").run(
      new Date(Date.now() - 86_400_000).toISOString(),
      eventId,
    );

    expect(() => cancelBooking(db, userId, booking.id)).toThrow(
      "Event has already started, cannot cancel booking",
    );

    const savedBooking = db
      .prepare("SELECT status FROM bookings WHERE id = ?")
      .get(booking.id);
    expect(savedBooking?.status).toBe("confirmed");

    const event = db
      .prepare("SELECT seats_remaining FROM events WHERE id = ?")
      .get(eventId);
    expect(event?.seats_remaining).toBe(3);
  });
});

test("cancelling twice restores the seats only once", () => {
  withBookingDatabase((db, userId, eventId) => {
    const booking = bookTickets(db, userId, eventId, 2);

    cancelBooking(db, userId, booking.id);

    function cancelAgain() {
      cancelBooking(db, userId, booking.id);
    }

    expect(cancelAgain).toThrow("Booking is already cancelled");

    const savedBooking = db
      .prepare("SELECT status FROM bookings WHERE id = ?")
      .get(booking.id);
    expect(savedBooking?.status).toBe("cancelled");

    const event = db
      .prepare("SELECT seats_remaining FROM events WHERE id = ?")
      .get(eventId);
    expect(event?.seats_remaining).toBe(5);
  });
});

test("only the booking owner can cancel their booking", () => {
  withBookingDatabase((db, userId, eventId) => {
    const booking = bookTickets(db, userId, eventId, 2);

    const otherUserId = 2;
    db.prepare("INSERT INTO users (id) VALUES (?)").run(otherUserId);

    function cancelByOtherUser() {
      cancelBooking(db, otherUserId, booking.id);
    }
    
    expect(cancelByOtherUser).toThrow(
      "Booking not found or user does not have permission to cancel this booking",
    );

    const savedBooking = db
      .prepare("SELECT status FROM bookings WHERE id = ?")
      .get(booking.id);
    expect(savedBooking?.status).toBe("confirmed");
    
    const event = db
      .prepare("SELECT seats_remaining FROM events WHERE id = ?")
      .get(eventId);
    expect(event?.seats_remaining).toBe(3);
  });
});