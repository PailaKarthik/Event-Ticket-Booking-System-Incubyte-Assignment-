export const databaseSchema = `
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY
  );
  CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY,
    starts_at TEXT NOT NULL,
    seats_remaining INTEGER NOT NULL,
    ticket_price_cents INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS bookings (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id),
    event_id INTEGER NOT NULL REFERENCES events(id),
    quantity INTEGER NOT NULL,
    total_price_cents INTEGER NOT NULL,
    status TEXT NOT NULL,
    booked_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
`;
