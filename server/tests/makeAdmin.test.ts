import type { DatabaseSync } from "node:sqlite";
import { expect, test } from "vitest";
import { makeAdmin } from "../src/auth/makeAdmin.ts";
import { openDatabase } from "../src/db/openDatabase.ts";

function withUsers(run: (db: DatabaseSync) => void) {
  const db = openDatabase(":memory:");
  try {
    db.exec(`
      INSERT INTO users (email, password_hash, role) VALUES
        ('reviewer@example.com', 'reviewer-test-hash', 'user'),
        ('customer@example.com', 'customer-test-hash', 'user')
    `);
    run(db);
  } finally {
    db.close();
  }
}

test("makeAdmin promotes only the existing account for the supplied email", function () {
  withUsers(function (db) {
    makeAdmin(db, " Reviewer@Example.com ");

    expect(db.prepare("SELECT email, role, password_hash FROM users ORDER BY id").all()).toEqual([
      { email: "reviewer@example.com", role: "admin", password_hash: "reviewer-test-hash" },
      { email: "customer@example.com", role: "user", password_hash: "customer-test-hash" },
    ]);
  });
});

test("makeAdmin rejects an unknown email without creating an account", function () {
  withUsers(function (db) {
    expect(function () {
      makeAdmin(db, "missing@example.com");
    }).toThrow("Register this email before making it an admin");

    expect(db.prepare("SELECT COUNT(*) AS count FROM users").get()?.count).toBe(2);
    expect(db.prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'admin'").get()?.count).toBe(0);
  });
});

test("running makeAdmin twice leaves the same account as admin", function () {
  withUsers(function (db) {
    makeAdmin(db, "reviewer@example.com");
    makeAdmin(db, "reviewer@example.com");

    expect(db.prepare("SELECT email FROM users WHERE role = 'admin'").all()).toEqual([
      { email: "reviewer@example.com" },
    ]);
  });
});
