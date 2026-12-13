import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { expect, test } from "vitest";
import { createApp } from "../src/app.ts";
import { issueAuthToken } from "../src/auth/authTokens.ts";
import { openDatabase } from "../src/db/openDatabase.ts";

async function withAdminOverview(run: (url: string, adminToken: string, userToken: string) => Promise<void>) {
  const db = openDatabase(":memory:");
  const server = createServer(createApp(db));
  try {
    db.exec(`
      INSERT INTO users (id, role) VALUES (1, 'admin'), (2, 'user');
      INSERT INTO events (id, name, starts_at, seats_remaining, ticket_price_cents) VALUES
        (1, 'Next show', '2099-12-01T19:00:00.000Z', 3, 1500),
        (2, 'Old show', '2000-01-01T19:00:00.000Z', 9, 2200),
        (3, 'No bookings', '2099-12-02T19:00:00.000Z', 5, 1200);
      INSERT INTO bookings (user_id, event_id, quantity, total_price_cents, status, booked_at) VALUES
        (2, 1, 2, 3000, 'confirmed', '2026-12-10T10:00:00.000Z'),
        (2, 1, 3, 4500, 'cancelled', '2026-12-10T11:00:00.000Z'),
        (2, 2, 1, 2200, 'confirmed', '1999-12-20T10:00:00.000Z');
    `);
    const ready = once(server, "listening");
    server.listen(0, "127.0.0.1");
    await ready;
    const { port } = server.address() as AddressInfo;
    await run("http://127.0.0.1:" + port + "/api", issueAuthToken(db, 1), issueAuthToken(db, 2));
  } finally {
    try {
      if (server.listening) await new Promise<void>((resolve, reject) => {
        server.close((error) => error ? reject(error) : resolve());
      });
    } finally { db.close(); }
  }
}

test("admin overview requires admin privileges", async function () {
  await withAdminOverview(async function (base, _adminToken, userToken) {
    expect((await fetch(base + "/admin/events")).status).toBe(401);
    const response = await fetch(base + "/admin/events", { headers: { Authorization: "Bearer " + userToken } });
    expect(response.status).toBe(403);
  });
});

test("admin overview separates past and upcoming events and counts only confirmed bookings", async function () {
  await withAdminOverview(async function (base, adminToken) {
    const response = await fetch(base + "/admin/events", { headers: { Authorization: "Bearer " + adminToken } });
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toMatchObject({
      upcoming: [
        { id: 1, seats: 3, ticketsBooked: 2, bookingCount: 1, bookedValueCents: 3000 },
        { id: 3, seats: 5, ticketsBooked: 0, bookingCount: 0, bookedValueCents: 0 },
      ],
      past: [{ id: 2, ticketsBooked: 1, bookingCount: 1, bookedValueCents: 2200 }],
    });
    const publicEvents = await fetch(base + "/events");
    expect(await publicEvents.json()).toMatchObject([{ id: 1 }, { id: 3 }]);
  });
});
