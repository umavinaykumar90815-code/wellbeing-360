# Wellbeing 360 Java backend

Java 21 / Spring Boot 3.4 transactional service for authentication, sessions,
registrations, and attendance. JPA uses `ddl-auto: validate`; it does not create
or migrate the Prisma tables.

## Configure and run (PowerShell)

Set `DATABASE_URL`, `AUTH_SECRET` (the same value as the Next.js application,
at least 32 UTF-8 bytes), and optionally `FRONTEND_URL` in the process
environment. From the repository root:

```powershell
mvn -f backend-java\pom.xml test
mvn -f backend-java\pom.xml spring-boot:run
```

The service listens on port `8080`. `wellbeing360_session` cookies are
compatible with the existing Next.js signer; bearer authorization is also
accepted. Use `FRONTEND_URL` for one or more comma-separated CORS origins.

`POST /api/auth/register` accepts `fullName`, `email`, and `password`, creates a
student account, and returns the same user and token fields as login. Email is
trimmed and lowercased, and passwords must contain at least eight characters.
An existing email returns `409` with an explanatory `message`.
