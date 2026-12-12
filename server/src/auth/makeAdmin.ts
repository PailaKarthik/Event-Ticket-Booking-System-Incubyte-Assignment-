import type { DatabaseSync } from "node:sqlite";

export function makeAdmin(_db: DatabaseSync, _email: string): void {
  throw new Error("makeAdmin is not implemented");
}
