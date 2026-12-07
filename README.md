# Wellbeing 360

Wellbeing 360 is a campus wellness platform for activity scheduling,
registration and waitlists, attendance, non-clinical educational resources,
student feedback, and staff administration. It is an educational support
service, not a clinical service.

## Architecture

- **Next.js** (`app/`, `components/`, `lib/`): primary web application,
  server-rendered student and staff routes, Prisma APIs, and authentication.
- **Vite + React** (`frontend/`): alternate client application. It calls the
  Spring Boot API for authentication, activities, registrations, attendance,
  and staff administration, and the FastAPI service for resources and
  feedback.
- **Spring Boot / Java 21** (`backend-java/`): transactional sessions,
  registration/waitlist promotion, attendance, and staff APIs. Hibernate uses
  `ddl-auto: validate`; Prisma migrations own the database schema.
- **FastAPI / Python** (`backend-python/`): resource and feedback APIs plus
  supporting analytics.
- **PostgreSQL + Prisma ORM 7**: shared persistence schema and versioned SQL
  migrations in `prisma/migrations/`.

## Prerequisites

- Node.js 20.9 or later and npm
- PostgreSQL
- Java 21 and Maven
- Python 3.11 or later and pip

## Environment

Set secrets in an ignored `.env` file at the repository root or in the
appropriate process environment. Never commit credentials.

| Variable | Required by | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Next.js, Java, Python | PostgreSQL connection string |
| `AUTH_SECRET` | Next.js, Java, Python | Shared session/check-in signing secret; use at least 32 UTF-8 bytes |
| `ADMIN_EMAIL` | Next.js, Java | Administrator bootstrap email; defaults to `admin@wellbeing360.local` |
| `ADMIN_PASSWORD` | Next.js, Java, Prisma seed | Administrator bootstrap password; use 12–72 UTF-8 bytes |
| `FRONTEND_URL` | Java, Python | Allowed frontend origin(s); comma-separated for multiple origins |
| `PASSWORD_RESET_URL` | Java | Optional password-reset link base URL |
| `SPRING_MAIL_HOST`, `SPRING_MAIL_PORT`, `SPRING_MAIL_USERNAME`, `SPRING_MAIL_PASSWORD` | Java, optional | SMTP delivery for password reset |
| `VITE_JAVA_API_URL` | Vite | Spring Boot base URL; defaults to `http://localhost:8080` |
| `VITE_PYTHON_API_URL` | Vite | FastAPI base URL; defaults to `http://localhost:8000` |

For Vite, copy `frontend/.env.example` to `frontend/.env` and adjust the API
URLs if needed. Java and Python also read `DATABASE_URL`, `AUTH_SECRET`, and
`FRONTEND_URL` from their process environment.

## Install and migrate

From the repository root:

```powershell
npm ci
Push-Location frontend
npm ci
Pop-Location
```

Set the environment variables above, then apply checked-in Prisma migrations:

```powershell
npx prisma migrate deploy
npx prisma generate
```

To load sample activity and non-login synthetic student records in a
development database, configure `ADMIN_EMAIL` and `ADMIN_PASSWORD`, then run:

```powershell
npm run db:seed
```

Seeded synthetic students receive randomly generated credentials and cannot
sign in. Create real student accounts through registration and provision staff
accounts through the administrator.

## Run locally

Run each service in its own terminal from the repository root.

**Next.js**

```powershell
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

**Vite frontend**

```powershell
Push-Location frontend
npm run dev
Pop-Location
```

Open the Vite URL printed in the terminal (normally
[http://localhost:5173](http://localhost:5173)).

**Spring Boot**

```powershell
mvn -f backend-java\pom.xml spring-boot:run
```

The API listens on port `8080`. `AUTH_SECRET` and `DATABASE_URL` must match the
Next.js/Python configuration; the administrator bootstrap requires
`ADMIN_PASSWORD`.

**FastAPI**

Install dependencies once, then start the server:

```powershell
python -m pip install -r backend-python\requirements.txt
python -m uvicorn main:app --app-dir backend-python --reload --host 127.0.0.1 --port 8000
```

The API listens on port `8000`.

## Tests

Run the complete T01–T08 acceptance suite and generate `TEST_REPORT.md`:

```powershell
npm run test:acceptance
```

The runner executes Next.js source-contract tests, the complete Java JUnit
suite, and Python API acceptance tests. It records actual test outcomes for:

| Case | Coverage |
| --- | --- |
| T01 | Valid/invalid login and exact invalid-credentials message |
| T02 | Activity calendar category filter and seat/waitlist counts |
| T03 | Open-session registration and cancellation |
| T04 | Full-session waitlist assignment and promotion |
| T05 | Attendance log, check-in timestamp, and rotating pass |
| T06 | Eight educational resources, category filtering, and help contacts |
| T07 | Feedback validation and persistence operation |
| T08 | Non-admin denial at Java and server-rendered Next.js admin boundaries |

To run the requested production builds and the Java suite independently:

```powershell
npm run build
Push-Location frontend
npm run build
Pop-Location
mvn -f backend-java\pom.xml test
```
