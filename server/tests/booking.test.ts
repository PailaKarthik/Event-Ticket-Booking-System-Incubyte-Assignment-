import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { expect, test } from 'vitest';
import { bookTickets } from '../src/bookings/bookTickets.js';

test('booking 2 of 5 seats saves a confirmed booking and leaves 3 seats', () => {
  const directory = mkdtempSync(join(tmpdir(), 'ticket-booking-'));
  const filename = join(directory, 'booking.sqlite');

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
          status TEXT NOT NULL
        );
      `);

      const userId = 1;
      const eventId = 10;
      const tomorrow = new Date(Date.now() + 86_400_000).toISOString();

      db.prepare('INSERT INTO users (id) VALUES (?)').run(userId);
      db.prepare(`
        INSERT INTO events (id, starts_at, seats_remaining, ticket_price_cents)
        VALUES (?, ?, ?, ?)
      `).run(eventId, tomorrow, 5, 1500);

      const booking = bookTickets(db, userId, eventId, 2);

      expect(booking.status).toBe('confirmed');
      expect(db.prepare(`
        SELECT id, user_id, event_id, quantity, total_price_cents, status
        FROM bookings
      `).all()).toEqual([{
        id: booking.id,
        user_id: userId,
        event_id: eventId,
        quantity: 2,
        total_price_cents: 3000,
        status: 'confirmed',
      }]);

      expect(db.prepare(`
        SELECT seats_remaining FROM events WHERE id = ?
      `).get(eventId)).toEqual({ seats_remaining: 3 });
    } finally {
      db.close();
    }
  } finally {
    rmSync(directory, { recursive: true });
  }
});