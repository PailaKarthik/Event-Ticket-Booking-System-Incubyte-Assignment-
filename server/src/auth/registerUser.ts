import type { DatabaseSync } from "node:sqlite";

export function registerUser(
  _db: DatabaseSync,
  _input: { email: string; password: string },
): { id: number; email: string; role: "user" } {
  throw new Error("Registration not implemented");
}
