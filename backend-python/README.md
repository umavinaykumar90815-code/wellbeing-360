# Wellbeing 360 Python API

Python 3.12 FastAPI service implementing the application APIs against the existing
PostgreSQL schema. The service uses the same signed session cookie/Bearer token
and rotating check-in PIN format as the Next.js application. It does not create,
alter, or migrate database tables.

## Configure and run

Set `DATABASE_URL` to the existing PostgreSQL/Neon connection string and
`AUTH_SECRET` to the same secret used by the Next.js application (at least 32
UTF-8 bytes). `FRONTEND_URL` is an optional additional CORS origin; localhost
port 5173 is always allowed.

From the repository root:

```powershell
py -3.12 -m pip install -r backend-python\requirements.txt
py -3.12 -m uvicorn main:app --app-dir backend-python --reload --host 127.0.0.1 --port 8000
```

Or run Uvicorn from the `backend-python` directory with `python -m uvicorn
main:app --reload`.

The implemented endpoints are:

- `POST /api/attendance/verify`
- `GET /api/training`
- `POST /api/training/complete`
- `POST /api/feedback`
- `GET /api/feedback` (reviewer/admin only)
- `GET /api/resources`
- `GET /api/reviewer/metrics`

The resource endpoint returns eight non-clinical educational resources and
the campus and Tele-MANAS help contacts. Feedback submissions remain anonymous
and can include a rating, focus tags, optional comments, and an optional session.

Authentication supports the `wellbeing360_session` cookie or an
`Authorization: Bearer <token>` header. Request JSON uses the existing
camel-case API fields. FastAPI's OpenAPI documentation is available at `/docs`.
