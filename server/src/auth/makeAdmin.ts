import type { DatabaseSync } from "node:sqlite";

export function makeAdmin(db: DatabaseSync, email: string): void {
  const normalizedEmail = email.trim().toLowerCase();
  const result = db.prepare("UPDATE users SET role = 'admin' WHERE email = ?").run(normalizedEmail);

  if (result.changes === 0) {
    throw new Error("Register this email before making it an admin");
  }
}
