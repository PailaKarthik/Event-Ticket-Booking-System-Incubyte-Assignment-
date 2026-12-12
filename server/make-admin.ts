import { makeAdmin } from "./src/auth/makeAdmin.ts";
import { openAppDatabase } from "./src/db/openAppDatabase.ts";

const [email, ...extraArgs] = process.argv.slice(2);

if (!email?.trim() || extraArgs.length > 0) {
  console.error("Usage: npm run make-admin -- <registered-email>");
  process.exitCode = 1;
} else {
  try {
    const db = openAppDatabase();
    try {
      makeAdmin(db, email);
    } finally {
      db.close();
    }
    console.log("Admin access enabled. Sign in again.");
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Could not enable admin access");
    process.exitCode = 1;
  }
}
