# Project instructions

## Repository overview

- This is a French-language React 18 application built with Vite. The active frontend entry point is `src/main.jsx`; `index.html` loads it.
- `src/App.jsx` is the main application module and contains a large part of the UI and API orchestration. Reuse existing components and helpers under `src/components/`, `src/auth/`, `src/context/`, and `src/utils/` instead of duplicating logic.
- `server/index.js` is the Express/PostgreSQL API entry point. Supporting modules live in `server/`; database migrations and diagnostic/reset SQL live in `db/`.
- PostgreSQL is the source of truth for production data. Treat browser `localStorage` data as device-local or cached state, not as an authoritative server copy.
- The server requires Node.js 20 or newer.

## Setup and validation

- Install frontend dependencies with `npm ci`.
- Install API dependencies with `npm ci --prefix server`.
- Run the frontend with `npm run dev`.
- Run the API with `npm --prefix server start`; it listens on `PORT` or port `8000` and applies migrations at startup.
- Build the frontend with `npm run build`.
- Run frontend auth/unit tests with `node --test src/auth/*.test.js`.
- Run backend unit and PGlite integration tests with `node --test server/*.test.js`.
- For a narrow check, run the matching test file directly, for example `node --test server/treasury.integration.test.js`.
- There is no `npm test` or lint script in the root package. Do not invent a test command for a change; use the existing Node test files and Vite build.

## Frontend conventions

- Keep user-facing labels and errors in French unless a task explicitly requests another language.
- Resolve API URLs through `VITE_API_URL` when adding or modifying API calls. The frontend must never contain API secrets. In production, verify whether a build uses the configured backend URL or the `/api` proxy.
- Use the existing Axios/authorization context patterns in `src/App.jsx` and pass `Authorization: Bearer <token>` and `X-Association-ID` when needed. Do not change the API base URL or auth headers in a single component inconsistently.
- Reuse `resolveApiConfig()` in `src/auth/apiConfig.js` for configuration validation.
- Preserve association-scoped browser storage keys. Logout and association switching must not leak another association's local data.
- Prefer focused component changes over growing `src/App.jsx` further. Use existing French formatting helpers for currencies and `JJ/MM/AAAA HH:mm` date/time values.
- Do not edit or restore files in `_backups/`, `.muziki_backups/`, `dist/`, or zip/archive files unless the task explicitly targets one of those generated or archived artifacts.

## API, authentication, and authorization

- Keep HTTP handlers in `server/index.js` or the matching module under `server/` unless extracting a cohesive router improves the change.
- Public auth routes must stay public; routes requiring an authenticated association go through `requireAssociation`.
- Enforce roles with existing middleware and checks: President uses `requirePresident`, Treasurer uses `requireTreasurer`, and Super-Admin uses its dedicated router/middleware.
- Never trust `association_id`, member IDs, or role values supplied only by a request body. Derive the association from the verified JWT and `req.associationId`, and include `association_id` in every association-owned SQL query.
- Preserve session-version checks and password/session invalidation behavior.
- Never commit or log `JWT_SECRET`, database URLs, SMTP passwords, Stripe secrets, webhook secrets, or verification tokens.
- Return explicit HTTP status codes and concise French JSON errors consistent with the existing API.
- Use parameterized PostgreSQL queries. Do not interpolate request values into SQL.

## Database and business rules

- Add schema changes as numbered SQL migrations in `db/migrations/` and keep them ordered; add a matching PGlite migration to integration tests when the test database needs the new schema.
- Do not rewrite historical migrations as a quick fix; make a new migration for new or corrected behavior.
- Run startup migrations against a backup-tested database before deployment. Preserve the advisory-lock and transaction behavior in `runMigrations()`.
- For operations affecting multiple tables or financial records, use `BEGIN`, `COMMIT`, and `ROLLBACK` with a released client in `finally`.
- Keep association isolation in every member, contribution, transaction, correction, message, and export query.
- Preserve the treasury balance rules: rejected cheques and rejected contributions do not count; `expense` and `loan` transactions are negative; contributions, transactions, and `treasury_corrections` determine the balance.
- Use exact, validated money amounts and keep currency handling (`EUR`, `USD`, `GBP`) explicit. Respect contribution modes: `cash`, `bank`, and `cheque`, plus settlement statuses `available`, `pending`, `deposited`, and `rejected`.
- Keep receipt references, cheque fields, payment dates, and encashment contexts consistent with existing migration and API shapes.

## Change discipline

- Make a focused change and update directly related tests. Add or update an existing test for changed behavior rather than relying only on manual verification.
- Before adding a helper or route, search for an existing implementation with the same responsibility.
- Preserve existing API field aliases and backward-compatible response shapes when integrating legacy frontend code.
- Keep `db/schema.sql` and the migration files consistent. Never introduce seed associations, members, contributions, or balances as a default application state.
- Test security-sensitive changes with a second association and the relevant role (President, Treasurer, member, or Super-Admin).
- A test command or build failure must be reported accurately. Distinguish failures introduced by the change from existing baseline failures.
