import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { expect, test } from "vitest";
import { loginUser } from "../src/auth/loginUser.ts";
import { registerUser } from "../src/auth/registerUser.ts";
import { openDatabase } from "../src/db/openDatabase.ts";

const email = "buyer@example.com";
const password = "example-password-123";

function withLoginDatabase(run: (db: DatabaseSync) => void) {
  const directory = mkdtempSync(join(tmpdir(), "ticket-login-"));
  try {
    const db = openDatabase(join(directory, "login.sqlite"));
    try {
      run(db);
    } finally {
      db.close();
    }
  } finally {
    rmSync(directory, { recursive: true });
  }
}

test("login with the correct password returns the account without its password hash", function () {
  withLoginDatabase(function (db) {
    const user = registerUser(db, { email, password });

    const loggedInUser = loginUser(db, { email: " BUYER@example.com ", password });

    expect(loggedInUser).toEqual({ id: user.id, email, role: "user" });
  });
});

test("login rejects an incorrect password", function () {
  withLoginDatabase(function (db) {
    registerUser(db, { email, password });

    function attemptLogin() {
      loginUser(db, { email, password: "wrong-password" });
    }

    expect(attemptLogin).toThrow("Invalid email or password");
  });
});

test("login returns the same error for an unknown email", function () {
  withLoginDatabase(function (db) {
    function attemptLogin() {
      loginUser(db, { email, password });
    }

    expect(attemptLogin).toThrow("Invalid email or password");
  });
});
