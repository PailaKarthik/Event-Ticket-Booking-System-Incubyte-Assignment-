import { DatabaseSync } from "node:sqlite";
import { databaseSchema } from "./schema.ts";

export function openDatabase(filename: string): DatabaseSync {
  const db = new DatabaseSync(filename);
  try {
    db.exec("BEGIN IMMEDIATE");
    const userColumns = db.prepare("PRAGMA table_info(users)").all();
    if (userColumns.length === 1 && userColumns[0].name === "id") {
      db.exec(
        "ALTER TABLE users ADD COLUMN email TEXT;" +
        "ALTER TABLE users ADD COLUMN password_hash TEXT;" +
        "ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin'));",
      );
    }

    db.exec(databaseSchema);
    db.exec("COMMIT");
    return db;
  } catch (error) {
    try {
      if (db.isTransaction) db.exec("ROLLBACK");
    } finally {
      db.close();
    }
    throw error;
  }
}
