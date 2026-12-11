import { DatabaseSync } from "node:sqlite";
import { databaseSchema } from "./schema.js";

export function openDatabase(filename: string): DatabaseSync {
  const db = new DatabaseSync(filename);
  try {
    db.exec(databaseSchema);
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}
