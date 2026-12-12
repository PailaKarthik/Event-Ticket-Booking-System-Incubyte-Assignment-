import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import type { DatabaseSync } from "node:sqlite";
import { expect, test } from "vitest";
import { createApp } from "../src/app.ts";
import { issueAuthToken } from "../src/auth/authTokens.ts";
import { openDatabase } from "../src/db/openDatabase.ts";

const event = {
  code: "SHOW-001",
  name: "Studio Live",
  venue: "Main Hall",
  category: "Music",
  startsAt: "2099-12-01T19:00:00.000Z",
  priceCents: 1500,
  seats: 5,
};

async function withEventServer(run: (url: string, db: DatabaseSync) => Promise<void>) {
  const db = openDatabase(":memory:");
  const server = createServer(createApp(db));
  try {
    db.exec("INSERT INTO users (id, role) VALUES (1, 'user'), (2, 'admin')");
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", resolve);
    });
    const { port } = server.address() as AddressInfo;
    await run("http://127.0.0.1:" + port + "/api/events", db);
  } finally {
    try {
      if (server.listening) {
        await new Promise<void>((resolve, reject) => {
          server.close((error) => error ? reject(error) : resolve());
        });
      }
    } finally {
      db.close();
    }
  }
}

function postEvent(url: string, token?: string, body: object = event) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers.Authorization = "Bearer " + token;
  return fetch(url, { method: "POST", headers, body: JSON.stringify(body) });
}

function eventCount(db: DatabaseSync) {
  return db.prepare("SELECT COUNT(*) AS count FROM events").get()?.count;
}

test("event creation requires a valid token", async function () {
  await withEventServer(async function (url, db) {
    const missing = await postEvent(url);
    const unknown = await postEvent(url, "0".repeat(64));
    expect(missing.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(eventCount(db)).toBe(0);
  });
});

test("a regular user cannot create an event", async function () {
  await withEventServer(async function (url, db) {
    const response = await postEvent(url, issueAuthToken(db, 1));
    expect(response.status).toBe(403);
    expect(eventCount(db)).toBe(0);
  });
});

test("an admin can create an event", async function () {
  await withEventServer(async function (url, db) {
    const response = await postEvent(url, issueAuthToken(db, 2));
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ ...event, id: expect.any(Number) });
    expect(db.prepare("SELECT code, seats_remaining FROM events").all()).toEqual([
      { code: event.code, seats_remaining: event.seats },
    ]);
  });
});

test("event creation rejects duplicate codes", async function () {
  await withEventServer(async function (url, db) {
    const token = issueAuthToken(db, 2);
    const first = await postEvent(url, token);
    const duplicate = await postEvent(url, token, { ...event, code: " show-001 " });
    expect(first.status).toBe(201);
    expect(duplicate.status).toBe(409);
    expect(eventCount(db)).toBe(1);
  });
});

test("event creation rejects fractional seats", async function () {
  await withEventServer(async function (url, db) {
    const response = await postEvent(url, issueAuthToken(db, 2), { ...event, seats: 2.5 });
    expect(response.status).toBe(400);
    expect(eventCount(db)).toBe(0);
  });
});

function seedEventsForBrowse(db: DatabaseSync) {
  const insert = db.prepare(`
    INSERT INTO events (code, name, venue, category, starts_at, ticket_price_cents, seats_remaining)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  insert.run("LATE", "Comedy Night", "Main Hall", "Comedy", "2099-12-02T19:00:00.000Z", 3000, 5);
  insert.run("PAST", "Studio Live", "Main Hall", "Music", "2000-01-01T19:00:00.000Z", 1500, 5);
  insert.run("EARLY", "Studio Live", "Riverside Theatre", "Music", "2099-12-01T19:00:00.000Z", 1500, 5);
}

test("event listing excludes past events and orders upcoming events earliest first", async function () {
  await withEventServer(async function (url, db) {
    seedEventsForBrowse(db);
    const response = await fetch(url);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject([
      { code: "EARLY", name: "Studio Live", priceCents: 1500, seats: 5 },
      { code: "LATE", name: "Comedy Night", priceCents: 3000, seats: 5 },
    ]);
  });
});

const searchCases = [
  { filter: "name", query: { name: "studio" }, expectedCodes: ["EARLY"] },
  { filter: "venue", query: { venue: "Riverside Theatre" }, expectedCodes: ["EARLY"] },
  { filter: "category", query: { category: "Comedy" }, expectedCodes: ["LATE"] },
  {
    filter: "date range",
    query: { from: "2099-12-01T19:00:00.000Z", to: "2099-12-01T19:00:00.000Z" },
    expectedCodes: ["EARLY"],
  },
  { filter: "price range", query: { minPriceCents: "3000", maxPriceCents: "3000" }, expectedCodes: ["LATE"] },
  { filter: "combined filters", query: { venue: "Main Hall", category: "Comedy" }, expectedCodes: ["LATE"] },
  { filter: "no matches", query: { venue: "Main Hall", category: "Music" }, expectedCodes: [] },
] satisfies Array<{ filter: string; query: Record<string, string>; expectedCodes: string[] }>;

test.each(searchCases)("event search filters by $filter", async function ({ query, expectedCodes }) {
  await withEventServer(async function (url, db) {
    seedEventsForBrowse(db);
    const params = new URLSearchParams();
    for (const [name, value] of Object.entries(query)) params.set(name, value);
    const response = await fetch(url + "/search?" + params.toString());
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject(expectedCodes.map((code) => ({ code })));
  });
});

async function createManagedEvent(url: string, admin: string, payload = event) {
  const response = await postEvent(url, admin, payload);
  expect(response.status).toBe(201);
  return (await response.json()) as { id: number };
}

function requestEventChange(url: string, method: string, token?: string, payload?: object) {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = "Bearer " + token;
  if (payload) headers["Content-Type"] = "application/json";
  return fetch(url, { method, headers, body: payload ? JSON.stringify(payload) : undefined });
}

test.each([
  { method: "PUT", suffix: "", payload: event },
  { method: "DELETE", suffix: "", payload: undefined },
  { method: "POST", suffix: "/add-seats", payload: { seats: 5 } },
])("$method $suffix requires admin access", async function ({ method, suffix, payload }) {
  await withEventServer(async function (url, db) {
    const { id } = await createManagedEvent(url, issueAuthToken(db, 2));
    const endpoint = url + "/" + id + suffix;
    const unauthenticated = await requestEventChange(endpoint, method, undefined, payload);
    const regularUser = await requestEventChange(endpoint, method, issueAuthToken(db, 1), payload);
    expect(unauthenticated.status).toBe(401);
    expect(regularUser.status).toBe(403);
  });
});

test("an admin can edit event details without resetting available seats or the price already paid", async function () {
  await withEventServer(async function (url, db) {
    const admin = issueAuthToken(db, 2);
    const { id } = await createManagedEvent(url, admin);
    const booking = await requestEventChange(url + "/" + id + "/book", "POST", issueAuthToken(db, 1), { tickets: 2 });
    expect(booking.status).toBe(201);

    const { code, venue, category, startsAt } = event;
    const updated = await requestEventChange(url + "/" + id, "PUT", admin, {
      code, venue, category, startsAt, name: "Studio Live Encore", priceCents: 2000,
    });
    expect(updated.status).toBe(200);
    expect(await updated.json()).toMatchObject({ id, name: "Studio Live Encore", priceCents: 2000, seats: 3 });
    expect(db.prepare("SELECT name, seats_remaining FROM events WHERE id = ?").get(id)).toEqual({
      name: "Studio Live Encore", seats_remaining: 3,
    });
    expect(db.prepare("SELECT total_price_cents FROM bookings WHERE event_id = ?").get(id)?.total_price_cents).toBe(3000);
  });
});

test("editing an event rejects a code used by another event", async function () {
  await withEventServer(async function (url, db) {
    const admin = issueAuthToken(db, 2);
    await createManagedEvent(url, admin);
    const otherEvent = { ...event, code: "SHOW-002" };
    const other = await createManagedEvent(url, admin, otherEvent);
    const response = await requestEventChange(url + "/" + other.id, "PUT", admin, { ...otherEvent, code: " show-001 " });
    expect(response.status).toBe(409);
    expect(db.prepare("SELECT code FROM events WHERE id = ?").get(other.id)?.code).toBe("SHOW-002");
  });
});

test("an admin can delete an event with no bookings", async function () {
  await withEventServer(async function (url, db) {
    const admin = issueAuthToken(db, 2);
    const { id } = await createManagedEvent(url, admin);
    const response = await requestEventChange(url + "/" + id, "DELETE", admin);
    expect(response.status).toBe(204);
    expect(eventCount(db)).toBe(0);
  });
});

test("deleting an event cannot erase booking history", async function () {
  await withEventServer(async function (url, db) {
    const admin = issueAuthToken(db, 2);
    const { id } = await createManagedEvent(url, admin);
    const booking = await requestEventChange(url + "/" + id + "/book", "POST", issueAuthToken(db, 1), { tickets: 2 });
    expect(booking.status).toBe(201);

    const response = await requestEventChange(url + "/" + id, "DELETE", admin);
    expect(response.status).toBe(409);
    expect(eventCount(db)).toBe(1);
    expect(db.prepare("SELECT quantity FROM bookings WHERE event_id = ?").get(id)?.quantity).toBe(2);
  });
});

test("an admin can add seats to the existing inventory", async function () {
  await withEventServer(async function (url, db) {
    const admin = issueAuthToken(db, 2);
    const { id } = await createManagedEvent(url, admin);
    const response = await requestEventChange(url + "/" + id + "/add-seats", "POST", admin, { seats: 50 });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ id, seats: 55 });
    expect(db.prepare("SELECT seats_remaining FROM events WHERE id = ?").get(id)?.seats_remaining).toBe(55);
  });
});

test("adding seats rejects a non-positive or fractional quantity", async function () {
  await withEventServer(async function (url, db) {
    const admin = issueAuthToken(db, 2);
    const { id } = await createManagedEvent(url, admin);
    for (const seats of [0, -1, 1.5]) {
      const response = await requestEventChange(url + "/" + id + "/add-seats", "POST", admin, { seats });
      expect(response.status).toBe(400);
    }
    expect(db.prepare("SELECT seats_remaining FROM events WHERE id = ?").get(id)?.seats_remaining).toBe(5);
  });
});
