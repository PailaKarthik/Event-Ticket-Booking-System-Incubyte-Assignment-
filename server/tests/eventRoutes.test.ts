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
