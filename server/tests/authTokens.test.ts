import type { DatabaseSync } from "node:sqlite";
import { expect, test } from "vitest";
import { issueAuthToken, verifyAuthToken } from "../src/auth/authTokens.ts";
import { openDatabase } from "../src/db/openDatabase.ts";

const now = Date.UTC(2026, 11, 12);
const oneHourMs = 60 * 60 * 1000;

function withTokenDatabase(run: (db: DatabaseSync) => void) {
  const db = openDatabase(":memory:");
  try {
    db.exec("INSERT INTO users (id) VALUES (1)");
    run(db);
  } finally {
    db.close();
  }
}

test("an issued token resolves to the account without storing the raw token", function () {
  withTokenDatabase(function (db) {
    const token = issueAuthToken(db, 1, now);

    expect(token).toMatch(/^[a-f0-9]{64}$/);
    expect(verifyAuthToken(db, token, now)).toEqual({ userId: 1, role: "user" });
    const savedToken = db.prepare("SELECT token_hash FROM auth_tokens").get();
    expect(savedToken?.token_hash).toMatch(/^[a-f0-9]{64}$/);
    expect(savedToken?.token_hash).not.toBe(token);
  });
});

test("verification rejects an unknown token", function () {
  withTokenDatabase(function (db) {
    expect(verifyAuthToken(db, "0".repeat(64), now)).toBeNull();
  });
});

test("verification rejects a token at its expiry time", function () {
  withTokenDatabase(function (db) {
    const token = issueAuthToken(db, 1, now);

    expect(verifyAuthToken(db, token, now + oneHourMs - 1)).toEqual({
      userId: 1,
      role: "user",
    });
    expect(verifyAuthToken(db, token, now + oneHourMs)).toBeNull();
  });
});
