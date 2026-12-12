export const databaseSchema = `
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY,
    email TEXT,
    password_hash TEXT,
    role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin'))
  );
  CREATE UNIQUE INDEX IF NOT EXISTS users_email_unique ON users(email);
  CREATE TABLE IF NOT EXISTS auth_tokens (
    token_hash TEXT PRIMARY KEY NOT NULL,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY,
    code TEXT,
    name TEXT,
    venue TEXT,
    category TEXT,
    starts_at TEXT NOT NULL,
    seats_remaining INTEGER NOT NULL,
    ticket_price_cents INTEGER NOT NULL
  );
  CREATE UNIQUE INDEX IF NOT EXISTS events_code_unique ON events(code);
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
