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

Public registration rejects unknown fields such as `role`; registered accounts
are always students. The startup seeder provisions one administrator using
`ADMIN_EMAIL` and `ADMIN_PASSWORD`. Configure `ADMIN_PASSWORD` to a unique
secret of at least 12 characters (at most 72 UTF-8 bytes) before startup.
Admin-only APIs are `GET /api/admin/users`,
`POST /api/admin/users` (provision an operator or reviewer),
`PATCH /api/admin/users/{id}/status` (accepts `active` and optionally `role`),
`POST /api/admin/users/{id}/reset-password`, and `GET /api/admin/audit-logs`.
`PATCH` is enabled for configured CORS origins. Administrator role assignment
and editing administrator accounts are prohibited through the API. Account
suspension immediately blocks login and protected requests with HTTP 403.

Student password recovery uses `POST /api/auth/forgot-password` with an email
and returns the one-time `resetToken` plus `expiresInMinutes` for the
verification-code flow. `POST /api/auth/reset-password` accepts `email`,
`resetToken`, and `newPassword`. Tokens are returned with `Cache-Control:
no-store`, stored only as SHA-256 hashes (hex, compatible with Prisma), expire
after 15 minutes, and cannot be reused. Optional email delivery can be enabled
with Spring Mail (`SPRING_MAIL_HOST`, `SPRING_MAIL_PORT`,
`SPRING_MAIL_USERNAME`, `SPRING_MAIL_PASSWORD` and related `spring.mail.*`
settings) and `PASSWORD_RESET_URL`.

The Java mappings expect the database migration to add `"User"."active"` and
the quoted `"AdminAuditLog"` and `"PasswordResetToken"` tables. Hibernate only
validates this schema; the Java backend does not create or migrate those tables.

Student registrations are exposed through `GET /api/registrations` (including
attendance and upcoming rotating check-in passes), `POST /api/registrations`,
and `DELETE` or `PATCH /api/registrations/{id}`. Registration statuses are
`REGISTERED`, `WAITLISTED`, and `CANCELLED`; cancellation promotes the earliest
waitlisted student. Apply the matching Prisma migration before starting this
service.
