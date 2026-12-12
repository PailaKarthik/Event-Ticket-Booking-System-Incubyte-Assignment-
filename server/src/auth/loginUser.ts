import type { DatabaseSync } from "node:sqlite";
import { verifyPassword } from "./passwords.ts";

export function loginUser(
  db: DatabaseSync,
  input: { email: string; password: string },
): { id: number; email: string; role: "user" | "admin" } {
  const email = input.email.trim().toLowerCase();
  const user = db
  
    .prepare("SELECT id, email, role, password_hash FROM users WHERE email = ?")
    .get(email) as
    | {
        id: number;
        email: string;
        role: "user" | "admin";
        password_hash: string | null;
      }
    | undefined;

  const passwordMatches = verifyPassword(input.password, user?.password_hash);

  if (!user || !passwordMatches) {
    throw new Error("Invalid email or password");
  }

  return { id: user.id, email: user.email, role: user.role };
}
