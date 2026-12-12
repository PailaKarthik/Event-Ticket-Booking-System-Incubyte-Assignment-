import { createApp } from "./src/app.ts";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { openDatabase } from "./src/db/openDatabase.ts";

const dataDirectory = join(import.meta.dirname, "data");
mkdirSync(dataDirectory, { recursive: true });
const db = openDatabase(join(dataDirectory, "event-booking.sqlite"));

const app = createApp(db);
const port = 3000;

app.listen(port, '127.0.0.1', () => {
  console.log(`Listening on http://127.0.0.1:${port}`);
});
