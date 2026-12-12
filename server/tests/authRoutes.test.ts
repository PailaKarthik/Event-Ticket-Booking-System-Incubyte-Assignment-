import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import type { DatabaseSync } from "node:sqlite";
import { expect, test } from "vitest";
import { createApp } from "../src/app.ts";
import { verifyAuthToken } from "../src/auth/authTokens.ts";
import { registerUser } from "../src/auth/registerUser.ts";
import { openDatabase } from "../src/db/openDatabase.ts";

const credentials = { email: "buyer@example.com", password: "example-password-123" };

async function withAuthServer(run: (baseUrl: string, db: DatabaseSync) => Promise<void>) {
  const db = openDatabase(":memory:");
  const server = createServer(createApp(db));
  try {
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", resolve);
    });
    const { port } = server.address() as AddressInfo;
    await run("http://127.0.0.1:" + port, db);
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

function post(baseUrl: string, path: string, body: object) {
  return fetch(baseUrl + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

test("registration returns a regular user without exposing credentials", async function () {
  await withAuthServer(async function (baseUrl, db) {
    const response = await post(baseUrl, "/api/auth/register", { ...credentials, role: "admin" });

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({
      id: expect.any(Number),
      email: credentials.email,
      role: "user",
    });
    expect(db.prepare("SELECT role FROM users WHERE email = ?").get(credentials.email)).toEqual({
      role: "user",
    });
  });
});

test("duplicate registration returns 409", async function () {
  await withAuthServer(async function (baseUrl, db) {
    registerUser(db, credentials);

    const response = await post(baseUrl, "/api/auth/register", credentials);

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: "User with this email already exists" });
  });
});

test("registration and login reject invalid input", async function () {
  await withAuthServer(async function (baseUrl) {
    for (const path of ["/api/auth/register", "/api/auth/login"]) {
      const response = await post(baseUrl, path, { email: credentials.email, password: 123 });
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ error: "A valid email and password are required" });
    }
  });
});

test("login returns a usable token for valid credentials", async function () {
  await withAuthServer(async function (baseUrl, db) {
    const account = registerUser(db, credentials);

    const response = await post(baseUrl, "/api/auth/login", credentials);

    expect(response.status).toBe(200);
    const body = await response.json() as { token: string; user: unknown };
    expect(body.user).toEqual(account);
    expect(verifyAuthToken(db, body.token)).toEqual({ userId: account.id, role: "user" });
  });
});

test("login returns 401 and creates no token for a wrong password", async function () {
  await withAuthServer(async function (baseUrl, db) {
    registerUser(db, credentials);

    const response = await post(baseUrl, "/api/auth/login", { ...credentials, password: "wrong" });

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "Invalid email or password" });
    expect(db.prepare("SELECT COUNT(*) AS count FROM auth_tokens").get()).toEqual({ count: 0 });
  });
});
