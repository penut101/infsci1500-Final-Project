# Frontend setup and testing

These steps run the frontend and backend together against a local development database.

## Running the project

The backend uses Node.js, Express, and MySQL.

1. Install Node.js and run `npm install` in the project folder.
2. Copy `.env.example` to `.env`. Set the MySQL connection details and replace `SESSION_SECRET` with a long, random value. Keep `.env` private.
3. Set up a local MySQL database as described below.
4. Run `npm start` or `npm run dev` for automatic restarts during development.
5. Open `http://localhost:3000` and sign in with a staff account. The sample seed contains development login details.

With the database running and configured, `http://localhost:3000/api/health` checks its connection.

## MySQL setup

The database scripts target MySQL 8.0.16 or later. **The schema script drops the project's existing tables and their data before recreating them.** Use a new, empty development database, and check that it is selected before running the script.

1. Create and select a new database in MySQL Workbench:

   ```sql
   CREATE DATABASE school_admissions;
   USE school_admissions;
   ```

   If that name is already in use, choose a different one and use it for `DB_NAME` in `.env`.
2. Run `database/schema.sql` against the new database. It creates eight tables and the score-range triggers.
3. Run `database/seed.sql` once to add sample data. It includes demo staff accounts and passwords, so use it only for development.

`database/queries.sql` was written for the earlier schema and needs to be updated before use. The current statistics routes use the revised schema.

## Testing the connected frontend

Use a development database with sample data for these checks.

1. Sign in with a sample staff or admin account and confirm applicants and statistics load.
2. Search for an applicant by name or email, select View, and check their address, applications, and scores.
3. Add an applicant, then add an application and a test score from their details.
4. Change the application's status and verify the statistics reflect the change. Refresh the page and check that the records remain.
5. Edit the applicant, sign out, and confirm protected data is no longer visible.
6. Try invalid or duplicate data and confirm the page displays the backend's error message.

The interface currently shows and edits the first address returned for an applicant. It doesn't expose every field or administrative feature in the backend.
