# INFSCI 1500 - Database Management Final

This is our INFSCI 1500 group project. We're building a school admissions system where staff can manage applicant information, test scores, and admission decisions. The system also needs to show application counts by year, admission percentages, and average test scores for undergraduate and graduate applicants.

The project uses a Node.js backend and a MySQL database. A demo is hosted at [admissions.treyimiller.com](https://admissions.treyimiller.com). Local changes need to be deployed before they appear there.

It needs search and browsing, updates, aggregation queries, integrity checks, and at least seven relations. We'll also submit a report and demonstrate the system as a group.

Our current work plan is for Aiden to handle the initial E-R diagram and frontend, Trey to finalize the diagram and work on the database and backend, and Ryan to handle the SQL DDL and final report. The SQL files here are a starting point for the group to review.

## Project Directory Hierarchy

```text
infsci1500-Final-Project
    ├── database
    │   ├── queries.sql
    │   ├── schema.sql
    │   └── seed.sql
    ├── images
    │   └── e-r.png
    ├── public
    │   ├── app.js
    │   ├── index.html
    │   └── styles.css
    ├── .env.example
    ├── FRONTEND_SETUP.md
    ├── package.json
    ├── package-lock.json
    ├── README.md
    └── src
        ├── database.js
        ├── errors.js
        ├── middleware
        │   └── auth.js
        ├── routes
        │   ├── applicants.js
        │   ├── applications.js
        │   ├── auth.js
        │   ├── programs.js
        │   ├── staff.js
        │   └── stats.js
        ├── server.js
        └── validate.js
```

## Frontend

The frontend uses HTML, CSS, and JavaScript. Staff can sign in, search and edit applicants, add applications and test scores, change application statuses, and view statistics. The page uses the API and saves changes to MySQL.

The interface displays and edits the first address returned for an applicant. The backend can store multiple addresses. Statistics use the backend's calculation: admission percentage excludes pending applications, and the score averages use each applicant's best score per test.

See [FRONTEND_SETUP.md](FRONTEND_SETUP.md) for setup and testing steps.

## Still to do

- Update the standalone SQL queries and reconcile this README with the current schema and seed data.
- Confirm the team's choices for admission percentages and handling test retakes. The backend excludes pending applications from the percentage and uses each applicant's best score per test.
- Continue testing with the team, including staff permissions, status history, and error cases.
