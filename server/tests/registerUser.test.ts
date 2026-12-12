import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { registerUser } from "../src/auth/registerUser.ts";
import { openDatabase } from "../src/db/openDatabase.ts";

test("registration saves a regular user with a password hash", function () {
  const directory = mkdtempSync(join(tmpdir(), "ticket-registration-"));
  try {
    const db = openDatabase(join(directory, "registration.sqlite"));
    try {
      const email = "buyer@example.com";
      const password = "example-password-123";

      registerUser(db, { email, password });

      const savedUser = db
        .prepare("SELECT email, role, password_hash FROM users WHERE email = ?")
        .get(email);

      expect(savedUser).toMatchObject({ email, role: "user" });
      expect(savedUser?.password_hash).toEqual(expect.any(String));
      expect(savedUser?.password_hash).toBeTruthy();
      expect(savedUser?.password_hash).not.toBe(password);
    } finally {
      db.close();
    }
  } finally {
    rmSync(directory, { recursive: true });
  }
});

test("registration rejects duplicate emails regardless of case", function () {
  const directory = mkdtempSync(join(tmpdir(), "ticket-registration-"));
  try {
    const db = openDatabase(join(directory, "registration.sqlite"));
    try {
      const email = "buyer@example.com";
      const password = "example-password-123";
      const originalUser = registerUser(db, { email, password });

      function registerAgain() {
        registerUser(db, { email: email.toUpperCase(), password });
      }

      expect(registerAgain).toThrow("User with this email already exists");
      expect(db.prepare("SELECT id, email FROM users").all()).toEqual([
        { id: originalUser.id, email },
      ]);
    } finally {
      db.close();
    }
  } finally {
    rmSync(directory, { recursive: true });
  }
});
