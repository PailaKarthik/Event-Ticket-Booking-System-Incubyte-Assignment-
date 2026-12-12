import { createApp } from "./src/app.ts";
import { openAppDatabase } from "./src/db/openAppDatabase.ts";

const db = openAppDatabase();

const app = createApp(db);
const port = 3000;

app.listen(port, '127.0.0.1', () => {
  console.log(`Listening on http://127.0.0.1:${port}`);
});
