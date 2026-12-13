import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { expect, test } from "vitest";
import { createApp } from "../src/app.ts";
import { issueAuthToken } from "../src/auth/authTokens.ts";
import { openDatabase } from "../src/db/openDatabase.ts";

async function withRoster(run: (url: string, admin: string, customer: string) => Promise<void>) {
  const db = openDatabase(":memory:");
  const server = createServer(createApp(db));
  try {
    db.exec(`
      INSERT INTO users (id, email, password_hash, role) VALUES
        (1, 'admin@example.com', 'secret-test-hash', 'admin'),
        (2, 'buyer@example.com', 'secret-test-hash', 'user');
      INSERT INTO events (id, starts_at, seats_remaining, ticket_price_cents) VALUES
        (1, '2099-01-01T10:00:00.000Z', 3, 1500),
        (2, '2099-01-02T10:00:00.000Z', 5, 1500);
      INSERT INTO bookings (id, user_id, event_id, quantity, total_price_cents, status, booked_at) VALUES
        (1, 2, 1, 2, 3000, 'confirmed', '2026-12-10T10:00:00.000Z'),
        (2, 2, 1, 1, 1500, 'cancelled', '2026-12-10T11:00:00.000Z'),
        (3, 2, 2, 1, 1500, 'confirmed', '2026-12-10T12:00:00.000Z');
    `);
    const ready = once(server, "listening");
    server.listen(0, "127.0.0.1");
    await ready;
    const { port } = server.address() as AddressInfo;
    await run("http://127.0.0.1:" + port + "/api/events", issueAuthToken(db, 1), issueAuthToken(db, 2));
  } finally {
    try {
      if (server.listening) await new Promise<void>(function (resolve, reject) {
        server.close(function (error) { if (error) reject(error); else resolve(); });
      });
    } finally { db.close(); }
  }
}

function getRoster(url: string, eventId: number | string, token?: string) {
  return fetch(url + "/" + eventId + "/bookings", { headers: token ? { Authorization: "Bearer " + token } : {} });
}

test("only admins can see buyer details", async function () {
  await withRoster(async function (url, _admin, buyer) {
    expect((await getRoster(url, 1)).status).toBe(401);
    const forbidden = await getRoster(url, 1, buyer);
    expect(forbidden.status).toBe(403);
    expect(await forbidden.text()).not.toContain("buyer@example.com");
  });
});

test("an admin sees only the selected event's bookings and no credentials", async function () {
  await withRoster(async function (url, admin) {
    const response = await getRoster(url, 1, admin);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual([
      { id: 2, customerEmail: "buyer@example.com", quantity: 1, totalPriceCents: 1500, status: "cancelled", bookedAt: "2026-12-10T11:00:00.000Z" },
      { id: 1, customerEmail: "buyer@example.com", quantity: 2, totalPriceCents: 3000, status: "confirmed", bookedAt: "2026-12-10T10:00:00.000Z" },
    ]);
  });
});

test("the roster reports an unknown event or invalid ID", async function () {
  await withRoster(async function (url, admin) {
    const missing = await getRoster(url, 99, admin);
    expect(missing.status).toBe(404);
    expect(await missing.json()).toEqual({ error: "Event not found" });
    expect((await getRoster(url, "abc", admin)).status).toBe(400);
  });
});
