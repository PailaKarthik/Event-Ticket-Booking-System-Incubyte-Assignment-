import { randomBytes, scryptSync } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";

export function registerUser(
  db: DatabaseSync,
  input: { email: string; password: string },
): { id: number; email: string; role: "user" } {
  const email = input.email.trim().toLowerCase();
  if (!email || !input.password) {
    throw new Error("Email and password are required");
  }

  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(input.password, salt, 64, {
    N: 32768,
    r: 8,
    p: 3,
    maxmem: 64 * 1024 * 1024,
  }).toString("hex");

  const result = db
    .prepare("INSERT INTO users (email, password_hash, role) VALUES (?, ?, 'user') ON CONFLICT(email) DO NOTHING")
    .run(email, salt + ":" + hash);

  if (result.changes === 0) {
    throw new Error("User with this email already exists");
  }

  return { id: Number(result.lastInsertRowid), email, role: "user" };
}
