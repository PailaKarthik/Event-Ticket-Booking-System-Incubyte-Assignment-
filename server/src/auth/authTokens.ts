import { createHash, randomBytes } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";

export type AuthenticatedUser = { userId: number; role: "user" | "admin" };

const tokenLifetimeMs = 60 * 60 * 1000;

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function issueAuthToken(db: DatabaseSync, userId: number, now = Date.now()): string {
  const token = randomBytes(32).toString("hex");
  db.prepare("INSERT INTO auth_tokens (token_hash, user_id, expires_at) VALUES (?, ?, ?)")
    .run(hashToken(token), userId, now + tokenLifetimeMs);
  return token;
}

export function verifyAuthToken(
  db: DatabaseSync,
  token: string,
  now = Date.now(),
): AuthenticatedUser | null {
  if (!/^[a-f0-9]{64}$/.test(token)) {
    return null;
  }

  const user = db.prepare(
    'SELECT users.id AS userId, users.role FROM auth_tokens JOIN users ON users.id = auth_tokens.user_id ' +
    'WHERE auth_tokens.token_hash = ? AND auth_tokens.expires_at > ?',
  ).get(hashToken(token), now) as AuthenticatedUser | undefined;
  return user ?? null;
}
