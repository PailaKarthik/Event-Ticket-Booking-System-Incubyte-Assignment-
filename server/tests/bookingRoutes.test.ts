import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import type { DatabaseSync } from "node:sqlite";
import { expect, test } from "vitest";
import { createApp } from "../src/app.ts";
import { issueAuthToken } from "../src/auth/authTokens.ts";
import { openDatabase } from "../src/db/openDatabase.ts";
import { error } from "node:console";

async function withBookingServer(run: (url: string, db: DatabaseSync) => Promise<void>) {
  const db = openDatabase(":memory:");
  const server = createServer(createApp(db));
  try {
    db.exec("INSERT INTO users (id) VALUES (1), (2)");
    db.exec(`
      INSERT INTO events (id, starts_at, seats_remaining, ticket_price_cents)
      VALUES (1, '2099-12-01T19:00:00.000Z', 5, 1500),
             (2, '2000-01-01T19:00:00.000Z', 5, 1500),
             (3, '2099-03-01T19:00:00.000Z', 50, 1500)
             
    `);
    await new Promise<void>(function (resolve, reject) {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", resolve);
    });
    const { port } = server.address() as AddressInfo;
    await run("http://127.0.0.1:" + port + "/api/events", db);
  } finally {
    try {
      if (server.listening) {
        await new Promise<void>(function (resolve, reject) {
          server.close(function (error) {
            if (error) reject(error);
            else resolve();
          });
        });
      }
    } finally {
      db.close();
    }
  }
}

function postBooking(url: string, eventId: number, body: object, token?: string) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers.Authorization = "Bearer " + token;
  return fetch(url + "/" + eventId + "/book", {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
}

function seatsRemaining(db: DatabaseSync, eventId: number) {
  return db.prepare("SELECT seats_remaining FROM events WHERE id = ?").get(eventId)?.seats_remaining;
}

test("booking requires login", async function () {
  await withBookingServer(async function (url, db) {
    const response = await postBooking(url, 1, { tickets: 2 });
    expect(response.status).toBe(401);
    expect(seatsRemaining(db, 1)).toBe(5);
    expect(db.prepare("SELECT id FROM bookings").all()).toEqual([]);
  });
});

test("booking uses the signed-in user and saves the ticket price", async function () {
  await withBookingServer(async function (url, db) {
    const response = await postBooking(url, 1, { tickets: 2, userId: 2 }, issueAuthToken(db, 1));
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({ id: expect.any(Number), status: "confirmed" });
    expect(seatsRemaining(db, 1)).toBe(3);
    expect(db.prepare("SELECT user_id, event_id, quantity, total_price_cents FROM bookings").all()).toEqual([
      { user_id: 1, event_id: 1, quantity: 2, total_price_cents: 3000 },
    ]);
  });
});

test("booking rejects a non-integer ticket quantity", async function () {
  await withBookingServer(async function (url, db) {
    const response = await postBooking(url, 1, { tickets: 1.5 }, issueAuthToken(db, 1));
    expect(response.status).toBe(400);
    expect(seatsRemaining(db, 1)).toBe(5);
    expect(db.prepare("SELECT id FROM bookings").all()).toEqual([]);
  });
});

test("booking rejects an event that already started", async function () {
  await withBookingServer(async function (url, db) {
    const response = await postBooking(url, 2, { tickets: 2 }, issueAuthToken(db, 1));
    expect(response.status).toBe(409);
    expect(seatsRemaining(db, 2)).toBe(5);
    expect(db.prepare("SELECT id FROM bookings").all()).toEqual([]);
  });
});

test("only one of two users can book three of the five remaining seats", async function () {
  await withBookingServer(async function (url, db) {
    const firstToken = issueAuthToken(db, 1);
    const secondToken = issueAuthToken(db, 2);
    const [first, second] = await Promise.all([
      postBooking(url, 1, { tickets: 3 }, firstToken),
      postBooking(url, 1, { tickets: 3 }, secondToken),
    ]);
    expect([first.status, second.status].sort()).toEqual([201, 409]);
    expect(seatsRemaining(db, 1)).toBe(2);
    expect(db.prepare("SELECT user_id, quantity, status FROM bookings").all()).toEqual([
      { user_id: first.status === 201 ? 1 : 2, quantity: 3, status: "confirmed" },
    ]);
  });
});

test.only("limiting the booking seats to a 5", async () => {
  await withBookingServer(async function (url, db) {
    const firstToken = issueAuthToken(db, 1);
    const response = await postBooking(url , 3, {tickets : 10} , firstToken);
    expect(response.status).toBe(400);
  });
})

function getMyBookings(url: string, token?: string) {
  return fetch(new URL("/api/bookings/me", url), {
    headers: token ? { Authorization: "Bearer " + token } : {},
  });
}

function postCancellation(url: string, bookingId: number, token?: string) {
  return fetch(new URL("/api/bookings/" + bookingId + "/cancel", url), {
    method: "POST",
    headers: token ? { Authorization: "Bearer " + token } : {},
  });
}

async function createConfirmedBooking(url: string, token: string, tickets: number) {
  const response = await postBooking(url, 1, { tickets }, token);
  expect(response.status).toBe(201);
  return (await response.json()) as { id: number };
}

test("My Bookings requires login", async function () {
  await withBookingServer(async function (url) {
    const response = await getMyBookings(url);
    expect(response.status).toBe(401);
  });
});

test("My Bookings lists only the caller's bookings and their event details", async function () {
  await withBookingServer(async function (url, db) {
    db.exec("UPDATE events SET name = 'Studio Live' WHERE id = 1");
    const firstToken = issueAuthToken(db, 1);
    const secondToken = issueAuthToken(db, 2);
    const firstBooking = await createConfirmedBooking(url, firstToken, 2);
    const secondBooking = await createConfirmedBooking(url, secondToken, 1);

    const first = await getMyBookings(url, firstToken);
    const second = await getMyBookings(url, secondToken);
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(await first.json()).toMatchObject([
      { id: firstBooking.id, eventId: 1, eventName: "Studio Live", quantity: 2, totalPriceCents: 3000, status: "confirmed" },
    ]);
    expect(await second.json()).toMatchObject([
      { id: secondBooking.id, eventId: 1, eventName: "Studio Live", quantity: 1, totalPriceCents: 1500, status: "confirmed" },
    ]);
  });
});

test("cancellation requires login and leaves the booking unchanged", async function () {
  await withBookingServer(async function (url, db) {
    const booking = await createConfirmedBooking(url, issueAuthToken(db, 1), 2);
    const response = await postCancellation(url, booking.id);
    expect(response.status).toBe(401);
    expect(seatsRemaining(db, 1)).toBe(3);
    expect(db.prepare("SELECT status FROM bookings WHERE id = ?").get(booking.id)?.status).toBe("confirmed");
  });
});

test("another user cannot cancel the owner's booking", async function () {
  await withBookingServer(async function (url, db) {
    const booking = await createConfirmedBooking(url, issueAuthToken(db, 1), 2);
    const response = await postCancellation(url, booking.id, issueAuthToken(db, 2));
    expect(response.status).toBe(403);
    expect(seatsRemaining(db, 1)).toBe(3);
    expect(db.prepare("SELECT status FROM bookings WHERE id = ?").get(booking.id)?.status).toBe("confirmed");
  });
});

test("cancelling as the owner restores seats once and keeps the booking in history", async function () {
  await withBookingServer(async function (url, db) {
    const token = issueAuthToken(db, 1);
    const booking = await createConfirmedBooking(url, token, 2);
    expect(seatsRemaining(db, 1)).toBe(3);

    const cancelled = await postCancellation(url, booking.id, token);
    expect(cancelled.status).toBe(200);
    expect(await cancelled.json()).toMatchObject({ id: booking.id, status: "cancelled" });
    expect(seatsRemaining(db, 1)).toBe(5);

    const repeated = await postCancellation(url, booking.id, token);
    expect(repeated.status).toBe(409);
    expect(seatsRemaining(db, 1)).toBe(5);

    const history = await getMyBookings(url, token);
    expect(history.status).toBe(200);
    expect(await history.json()).toMatchObject([{ id: booking.id, status: "cancelled" }]);
  });
});
