<div align="center">
  <p><strong>INCUBYTE SOFTWARE CRAFTSPERSON TAKE-HOME</strong></p>
  <h1>&#127903; Ticketline</h1>
  <p><strong>Find your next event. Book with confidence.</strong></p>
  <p>Discover live events, reserve tickets, and manage bookings. One app for attendees and organisers.</p>
  <p>
    <kbd>React + TypeScript</kbd>
    <kbd>Express + SQLite</kbd>
    <kbd>Vitest: 63 passed</kbd>
  </p>
  <p>
    <a href="#quick-start">Quick start</a> &nbsp;&middot;&nbsp;
    <a href="#reviewer-walkthrough">Reviewer demo</a> &nbsp;&middot;&nbsp;
    <a href="#product-preview">Screenshots</a> &nbsp;&middot;&nbsp;
    <a href="docs/test-report.md">Test report</a> &nbsp;&middot;&nbsp;
    <a href="#my-ai-usage">My AI Usage</a>
  </p>
  <p>
    <img src="client/public/art/music.svg" alt="Music category illustration" width="152">
    <img src="client/public/art/theatre.svg" alt="Theatre category illustration" width="152">
    <img src="client/public/art/sports.svg" alt="Sports category illustration" width="152">
  </p>
</div>

---

> [!NOTE]
> **The key booking rule:** If two people each request 3 of the last 5 tickets, one booking succeeds, one gets a conflict, and 2 tickets remain. SQLite decides at booking time, even if both screens showed 5.

## Quick start

Use **Node.js 24** (verified on **24.13.0**) and npm. There are no API keys, default credentials, or external database services to configure.

From the repository root, open **two terminals** and keep both running:

**&#9881; Terminal 1: Express API**

```sh
cd server
npm ci
npm run dev
```

**&#128187; Terminal 2: React app**

```sh
cd client
npm ci
npm run dev
```

Open **[http://127.0.0.1:5173](http://127.0.0.1:5173)**. Vite forwards `/api` requests to Express at `127.0.0.1:3000`. The server creates `server/data/event-booking.sqlite` on first start. A new database has no events or admin accounts.

> If Windows PowerShell blocks `npm.ps1`, use `npm.cmd` in place of `npm` in these commands.

## Reviewer walkthrough

1. **Set up an admin.** Register at the app with a test address such as `reviewer@example.com`. In a third terminal, from the repository root, run the commands below. Sign out and sign back in to see **Admin studio**. This command promotes an existing account in your local database; public registration never grants admin access.

   ```sh
   cd server
   npm run make-admin -- reviewer@example.com
   ```

2. **Publish an event.** In **Admin studio → Create event**, pick a future date and category, set a price, and start with **5 tickets**.
3. **Book as a customer.** In a separate browser profile or private window, register a second account. Open **Discover**, find the event, and book **3 tickets**. Availability should drop to **2**. The booking should appear under **My bookings**.
4. **Check both sides.** In Admin studio, select the event or its **Bookings** button. The roster shows the buyer, quantity, booking time, total, and status. The dashboard counts confirmed tickets and recorded booking value, not payment revenue.
5. **Cancel before the event starts.** Cancel from the customer's **My bookings**. Availability returns to **5**. Refresh Admin studio: its confirmed total drops, while the cancelled booking still appears in the roster.

## Product preview

<details open>
<summary>&#127915; <strong>Discover events</strong> · Illustrated categories and a quick path to booking</summary>
<br>
<img src="docs/screenshots/discover.png" alt="Ticketline landing page with illustrated event categories" width="760">
</details>

<details>
<summary>&#128202; <strong>Admin studio</strong> · Booking metrics and separate Upcoming and Past event views</summary>
<br>
<img src="docs/screenshots/admin-studio.png" alt="Admin studio showing booking analytics, event management, and Upcoming and Past tabs" width="760">
</details>

## What the app covers

| &#127915; Attendee | &#128736; Admin |
| --- | --- |
| Register and sign in | Create, edit, and delete events; add seats |
| Search upcoming events by name or venue; filter by category, date, and price | Separate upcoming and past events |
| Book a quantity of tickets and view personal booking history | View confirmed-ticket analytics and per-event booking history |
| Cancel your own booking before the event starts | Preserve history by preventing deletion of events with bookings |

The responsive UI has light and dark modes and a first-sign-in tour that highlights the actual controls. The help button replays the tour.

## How it works

- **React, Vite, TypeScript and Tailwind CSS** power the client. **Node.js, Express, TypeScript and built-in SQLite** power the API. **Vitest** runs the test suite.
- **&#128274; Permissions are enforced on the server.** Signup creates a regular user. Admin routes check the authenticated role, and customers can only access or cancel their own bookings. Passwords use salted scrypt hashes, and the database stores hashes of expiring session tokens.
- **&#9889; Booking and inventory change together.** A short SQLite write transaction checks availability, updates the count, and saves the booking. If any step fails, none of those changes are kept. When two users each request 3 of the last 5 tickets, one booking succeeds, the other receives `409 Conflict`, and 2 tickets remain.
- **&#8634; Cancellation returns inventory once.** The booking status and inventory update occur in the same transaction. Event price edits do not rewrite the amount recorded on existing bookings.
- **Scope:** Bookings are by quantity rather than numbered seat. There is no payment gateway or temporary payment hold. The competing-request test verifies correctness on one server instance; it is not a throughput benchmark.

| Path | What lives there |
| --- | --- |
| `client/` | React interface, customer and admin flows, and local artwork |
| `server/src/` | API assembly, authentication, events, bookings, and SQLite schema |
| `server/tests/` | Service and HTTP integration tests (`server/sqlite.test.ts` checks file persistence) |
| [`docs/test-report.md`](docs/test-report.md) | Test results, coverage by behavior, and verification limits |
| [`prompts/`](prompts/) | Original AI session transcripts with permitted redactions |

## Run the checks

From the repository root, after `npm ci` in each folder:

```sh
cd server
npm test
npm run typecheck
cd ../client
npm run build
```

> [!TIP]
> **Last verified:** 63 tests across 11 files passed. The server type check and client production build also passed.

Tests use isolated SQLite databases and do not touch the app database. See the [test report](docs/test-report.md) for the cases covered and what was checked manually.

## My AI Usage

- **ChatGPT and ChatGPT Dot:** Used for clarifying requirements, learning SQLite and TDD, reviewing edge cases, pairing on selected implementation and test steps, building and checking the UI, and preparing this documentation.
- **OpenAI Codex:** Used for the initial TypeScript/SQLite setup, persistence test, and first deliberately failing booking test.
- **Review and reflection:** The sessions helped turn loose ideas into concrete checks, especially competing bookings and cancellation. The UI's displayed count can be stale; it is the server transaction that protects inventory. Payments and a blanket per-user ticket cap were discussed but deliberately left out of the assessment scope.

The [implementation chat](prompts/chatgpt-dot-incubyte.txt), [Codex setup and first booking test](prompts/openai-codex-booking-session.txt), and [preparation chat](prompts/chatgpt-incubyte-roadmap.txt) are included. The Git log records the test-first steps and AI attribution. Some locally verified Red and Green steps were committed together; the Git log has not been rewritten to present them as separate commits.
