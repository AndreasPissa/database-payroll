# Project Name

## Overview
A full-stack university payroll management application for handling employee lifecycle operations, salary category management, contract administration, payroll generation, and analytical reporting.

The system combines a browser-based interface with a RESTful Node.js/Express backend and a MariaDB/MySQL database layer that includes stored procedures, functions, and reporting views.

## Features
- Employee lifecycle management: hire permanent staff, register contract staff, edit employee details, and terminate employees with business-rule validation.
- Contract management: create, renew, list, filter, and track active/expiring contracts.
- Salary category operations: maintain salary bands, yearly increment rates, and bonus values with no-decrease safeguards.
- Automated payroll processing: generate monthly payroll records with support for permanent and contract salary logic.
- Salary breakdown engine: calculate detailed compensation components (base, increments, family allowance, research/library bonuses).
- Dashboard and reporting: operational KPIs, payroll summaries, salary trends, category statistics, and SQL view-based analytics.
- API-first architecture: modular Express routes for employees, departments, salary categories, payroll, reports, contracts, and dashboard endpoints.

## Technologies Used
- JavaScript (Node.js, Express.js)
- HTML5, CSS3, Vanilla JavaScript (frontend)
- SQL (MariaDB/MySQL)
- dotenv, CORS, body-parser, mysql2
- Nodemon (development)

## Project Structure
- app.js: Frontend application logic (API integration, page switching, forms, payroll/report UI rendering).
- index.html: Single-page UI layout with sections for dashboard, departments, categories, employees, payroll, and reports.
- styles.css: Application styling and responsive layout helpers.
- db.sql: Database schema, sample data, stored procedures, functions, and reporting views.
- backend/server.js: Main Express server, middleware, route mounting, health checks, and static file serving.
- backend/config/database.js: Connection pool and database helper functions (query, transactions, procedure calls).
- backend/routes/employees.js: Employee CRUD, hiring flows, contract assignment, termination, and child records.
- backend/routes/departments.js: Department CRUD and department-level employee lookups.
- backend/routes/salaryCategories.js: Salary category CRUD and controlled salary/bonus updates.
- backend/routes/contracts.js: Contract retrieval, updates, renewals, and deletion.
- backend/routes/payroll.js: Payroll generation, records, summaries, periods, and salary breakdown calculation.
- backend/routes/reports.js: Assignment reports and view-based analytics endpoints.
- backend/routes/dashboard.js: Dashboard statistics and distribution endpoints.
- backend/.env: Runtime configuration for server port, database connection, and CORS origin.

## How to Run
1. Prerequisites:
   - Node.js 18+ (recommended)
   - MariaDB/MySQL server
2. Create and initialize the database:
   - Create a database named `hy360_2025` (or use your own name).
   - Import the SQL script from `db.sql`.
3. Configure backend environment variables in `backend/.env`:
   - `PORT`
   - `DB_HOST`
   - `DB_USER`
   - `DB_PASSWORD`
   - `DB_NAME`
   - `DB_PORT`
   - `CORS_ORIGIN`
4. Install backend dependencies:
   - Open terminal in `backend/`
   - Run: `npm install`
5. Start the backend server:
   - Production mode: `npm start`
   - Development mode: `npm run dev`
6. Open the application:
   - Visit `http://localhost:3000` in your browser.

## Notes
- The frontend is served by the backend from the project root, so running the backend is enough to launch the full app.
- Payroll and hiring logic enforce specific assignment rules (for example, date constraints and salary decrease prevention).
- The SQL dump includes seed/sample data and prebuilt routines/views for analytics.
- There are currently no automated tests configured in the backend package scripts.
