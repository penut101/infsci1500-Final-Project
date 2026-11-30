# School Admissions System - Aiden, Trey, Ryan (G2)

This project helps admissions staff manage applicants, applications, test scores, and decisions. It uses a plain HTML/CSS/JavaScript frontend, a Node.js and Express API, and a MySQL database.

Staff can search applicants by name or email, add or edit their details, record applications and test scores, change application statuses, and view yearly statistics. Administrators can also create staff accounts and programs through the API. A [hosted demo](https://admissions.treyimiller.com) may not include local changes until they are deployed.

## Run locally

You need Node.js, npm, and MySQL 8.0.16 or later.

1. Run `npm install` in this folder.
2. Copy `.env.example` to `.env`. Set the database connection values and replace `SESSION_SECRET` with a long, random value. Keep `.env` private.
3. Create and select a new, empty MySQL database, and set its name as `DB_NAME` in `.env`:

   ```sql
   CREATE DATABASE school_admissions;
   USE school_admissions;
   ```

4. Run `database/schema.sql` in that database, followed by `database/seed.sql` once. **The schema script deletes the project's existing tables and their data before recreating them.** The seed contains fictional records and development-only accounts.
5. Run `npm start`, or `npm run dev` to restart the server when code changes. Open `http://localhost:3000`.
6. Sign in with a development account from `database/seed.sql`. Check `http://localhost:3000/api/health` to test the database connection.

See [FRONTEND_SETUP.md](FRONTEND_SETUP.md) for a walkthrough of the main features and manual checks.

## Project writeup

The [Report](INFSCI%201500%20Report%20-%20School%20Admissions.pdf) explains the system's assumptions, entity-relationship design, relational schema, normalization, implementation, testing, and limitations. It also includes screenshots and proposed SQL in Appendix A.

The report's design separates `degree_type` into a ninth relation. The current application and `database/schema.sql` use eight tables and keep degree type and level in `program`; the proposed schema has not been deployed or validated against the live system.

## How it fits together

The browser loads `public/index.html`, `styles.css`, and `app.js`. The JavaScript calls the Express API, which validates requests and reads or writes MySQL. Staff sign in using a session cookie; most applicant and statistics endpoints require sign-in, and staff management requires an admin role.

- `public/` contains the interface, styles, and browser-side behavior.
- `src/server.js` starts the app, configures sessions, and connects routes.
- `src/routes/` contains the authentication, applicant, application, program, staff, and statistics endpoints.
- `src/database.js`, `src/validate.js`, `src/errors.js`, and `src/middleware/` handle database access, input validation, errors, and permissions.
- `database/schema.sql` creates the eight tables and score-range triggers; `database/seed.sql` adds sample data.
- `database/queries.sql` contains historical examples for an earlier schema and needs updating before use with the current schema. The current statistics queries are in `src/routes/stats.js`.
- `images/e-r.png` contains the entity-relationship diagram.

## Data and statistics

An applicant can have multiple addresses, applications, and test attempts. Each application belongs to one program and has a status history. The interface displays and edits the first address returned for an applicant, although the database supports more.

The admission percentage is accepted applications divided by decided applications (accepted plus rejected); pending applications are excluded. If no applications have been decided, the rate is unavailable. Average scores use each applicant's best attempt per test, grouped by test and degree level for applicants with an application in the selected year. Test attempts are not restricted to that year, and different tests are kept separate because their scales differ.

## API overview

- `/api/health` checks the database connection.
- `/api/auth` handles login, logout, and the current session.
- `/api/programs` and `/api/test-types` list available choices; creating a program requires an admin.
- `/api/applicants` manages applicants, addresses, applications, and scores.
- `/api/applications` browses applications and changes or reads status history.
- `/api/stats` returns yearly counts, admission rates, and score averages.
- `/api/staff` lists and creates staff accounts for administrators.

The frontend covers the main staff workflow, but it does not expose every API feature. Continue testing permissions, status history, and error cases with the team.
