import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

function deriveKey(password: string, salt: string): Buffer {
  return scryptSync(password, salt, 64, {
    N: 32768,
    r: 8,
    p: 3,
    maxmem: 64 * 1024 * 1024,
  });
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  return salt + ":" + deriveKey(password, salt).toString("hex");
}

export function verifyPassword(
  password: string,
  storedHash: string | null | undefined,
): boolean {
  const parts = /^([0-9a-f]{32}):([0-9a-f]{128})$/.exec(storedHash ?? "");
  if (!parts) {
    // Do password-hashing work even when the account has no usable hash.
    deriveKey(password, "0".repeat(32));
    return false;
  }

  const candidate = deriveKey(password, parts[1]);
  const expected = Buffer.from(parts[2], "hex");
  return timingSafeEqual(candidate, expected);
}
