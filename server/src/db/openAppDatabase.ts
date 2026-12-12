import { mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { openDatabase } from "./openDatabase.ts";

export function openAppDatabase() {
  const customPath = process.env.EVENT_BOOKING_DB_PATH;
  const filename = customPath
    ? resolve(customPath)
    : join(import.meta.dirname, "..", "..", "data", "event-booking.sqlite");

  mkdirSync(dirname(filename), { recursive: true });
  return openDatabase(filename);
}
