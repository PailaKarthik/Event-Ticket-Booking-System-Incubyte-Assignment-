import type { DatabaseSync } from "node:sqlite";
import { hashPassword } from "./passwords.ts";

export function registerUser(
  db: DatabaseSync,
  input: { email: string; password: string },
): { id: number; email: string; role: "user" } {
  const email = input.email.trim().toLowerCase();
  if (!email || !input.password) {
    throw new Error("Email and password are required");
  }

  const passwordHash = hashPassword(input.password);

  const result = db
    .prepare("INSERT INTO users (email, password_hash, role) VALUES (?, ?, 'user') ON CONFLICT(email) DO NOTHING")
    .run(email, passwordHash);

  if (result.changes === 0) {
    throw new Error("User with this email already exists");
  }

  return { id: Number(result.lastInsertRowid), email, role: "user" };
}
