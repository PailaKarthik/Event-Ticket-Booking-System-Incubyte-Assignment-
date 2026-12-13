# Ticketline test report

**Run date:** December 13, 2026 · **App revision:** `861a9c3` · **Environment:** Windows, Node.js 24.13.0, npm 11.6.2.

| Check | Run from | Result |
| --- | --- | --- |
| `npm test` | `server/` | **63 passed** in **11 test files** |
| `npm run typecheck` | `server/` | Passed |
| `npm run build` | `client/` | Passed (TypeScript and Vite) |

Install locked dependencies first with `npm ci` in each directory. Node may print an experimental `node:sqlite` warning; it did not affect the test results.

## Automated coverage

| Area | Behaviors checked |
| --- | --- |
| SQLite persistence | Write, close, and reopen a disposable SQLite file; verify the saved data |
| Authentication | Register and log in, reject duplicate emails and invalid credentials, expire or reject invalid session tokens, and disallow public admin signup |
| Admin permissions and events | Restrict admin routes, create and edit events, add seats, reject invalid quantities, protect booking history from deletion, and promote only an existing local account |
| Discovery | Upcoming events, ordering, combined search filters, invalid filters, and no matches |
| Booking and cancellation | Write booking and inventory atomically, roll back on a forced write failure, prevent overselling under competing HTTP requests, limit history to its owner, and restore inventory only once on cancellation |
| Admin analytics and roster | Reject non-admin access, expose the fields needed for review, separate upcoming and past events, and exclude cancelled bookings from confirmed totals |

## Browser and reviewer checks

- An isolated reviewer run exercised local admin promotion, event creation, two buyers competing for the last tickets, and cancellation. With 5 available and two requests for 3, one request succeeded, one was rejected, and 2 remained. Cancelling the successful booking restored the count to 5.
- Browser smoke checks covered sign-in, the first-visit spotlight tour, sold-out controls, stale availability feedback, customer cancellation, and admin create/edit/add-seats/delete.
- The final UI pass checked the 10 category links, admin metrics after a booking, upcoming and past booking rosters, and no horizontal overflow at 320, 360, 768 and 1440 px.

These browser checks are separate from the 63 automated tests. The concurrency check uses one Express instance and does not measure multi-process deployment or throughput.
