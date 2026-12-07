from __future__ import annotations

import math
import os
import uuid
from datetime import date, datetime, timedelta, timezone
from typing import Annotated, Any

from fastapi import Depends, FastAPI, HTTPException, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import engine, get_db
from app.routers import api_router
from app.security import get_current_user, require_role, verify_check_in_code

ROLE_VALUES = {"STUDENT", "OPERATOR", "REVIEWER", "ADMIN"}
TRAINING_TIERS = ("BEGINNER", "INTERMEDIATE", "ADVANCED")
ACTIVITY_CATEGORIES = ("YOGA", "MOVE_30", "WALK", "SPORTS")
BARRIER_CODES = (
    "TIME",
    "LOCATION",
    "COST",
    "ACCESSIBILITY",
    "SCHEDULING",
    "FACILITIES",
    "OTHER",
)
RESOURCE_CATEGORIES = ("HELPLINE", "EMERGENCY", "CAMPUS_SUPPORT")
FEEDBACK_FOCUS_TAGS = {
    "ACCESSIBILITY",
    "TIMING",
    "LOCATION",
    "FACILITATOR",
    "CONTENT",
    "COMMUNICATION",
    "OTHER",
}
RESOURCE_LIBRARY = [
    {
        "id": "desk-posture",
        "name": "Desk posture ergonomics",
        "category": "ERGONOMICS",
        "description": "A practical, non-clinical guide to arranging a comfortable study space.",
        "steps": [
            "Keep your screen near eye level and about an arm's length away.",
            "Rest your feet on the floor or a stable support.",
            "Relax your shoulders and keep frequently used items within easy reach.",
        ],
    },
    {
        "id": "20-20-20",
        "name": "20-20-20 eye-strain reset",
        "category": "EYE_STRAIN",
        "description": "A short reminder to take regular visual breaks during screen study.",
        "steps": [
            "About every 20 minutes, look at something roughly 20 feet away.",
            "Keep looking for at least 20 seconds and blink naturally.",
            "Adjust screen brightness and text size for a comfortable view.",
        ],
    },
    {
        "id": "box-breathing",
        "name": "Box breathing for exam focus",
        "category": "BREATHING",
        "description": "An optional, gentle paced-breathing exercise for a brief study pause.",
        "steps": [
            "Sit comfortably and let your breathing stay easy.",
            "If comfortable, breathe in, pause, breathe out, and pause for a count of four each.",
            "Repeat for a few rounds; return to normal breathing or stop if uncomfortable.",
        ],
    },
    {
        "id": "sleep-hygiene",
        "name": "Sleep hygiene checklist",
        "category": "SLEEP",
        "description": "Simple routines that can make it easier to wind down before rest.",
        "steps": [
            "Keep a regular wind-down routine when your schedule allows.",
            "Make the sleep space comfortable, dim, and as quiet as practical.",
            "Set aside tomorrow's study list before settling down.",
        ],
    },
    {
        "id": "hydration-stretch",
        "name": "Hydration & stretch breaks",
        "category": "MOVEMENT",
        "description": "Gentle reminders to pause, drink water, and move during long study blocks.",
        "steps": [
            "Keep water nearby and sip to thirst.",
            "Stand, walk, or choose a comfortable seated stretch between study blocks.",
            "Move within a pain-free range and stop if anything feels uncomfortable.",
        ],
    },
    {
        "id": "hostel-meals",
        "name": "Balanced hostel meal tips",
        "category": "NUTRITION",
        "description": "General ideas for building satisfying meals from available campus options.",
        "steps": [
            "When available, combine a grain or staple with a protein-rich food.",
            "Add a fruit or vegetable when convenient and drink water with meals.",
            "Choose portions and foods that fit your preferences, access, and budget.",
        ],
    },
    {
        "id": "time-blocking",
        "name": "Academic time-blocking",
        "category": "TIME_MANAGEMENT",
        "description": "A flexible way to plan study tasks and breaks around your real schedule.",
        "steps": [
            "Pick one specific task and estimate a manageable first block.",
            "Schedule short breaks and leave buffer time between commitments.",
            "Review the plan at the end of the day and adjust without self-judgment.",
        ],
    },
    {
        "id": "peer-checkins",
        "name": "Peer support check-ins",
        "category": "PEER_SUPPORT",
        "description": "Ideas for supportive, respectful conversations with a trusted peer.",
        "steps": [
            "Ask whether now is a good time to talk and listen without rushing to fix.",
            "Share only what feels comfortable and respect each other's boundaries.",
            "For urgent or professional support, contact the campus or national help contacts below.",
        ],
    },
]
HELP_CONTACTS = [
    {
        "id": "klu-counseling-wellness",
        "name": "KL University Student Counseling & Wellness Center",
        "category": "CAMPUS_SUPPORT",
        "phoneNumber": "",
        "description": "Student Activity Center / Counseling Block, Vaddeswaram Campus.",
        "url": None,
        "displayOrder": 1,
    },
    {
        "id": "klu-campus-health",
        "name": "KLU Campus Health Center & Medical Dispensary",
        "category": "CAMPUS_SUPPORT",
        "phoneNumber": "",
        "description": "24/7 Campus Medical Unit, Vaddeswaram.",
        "url": None,
        "displayOrder": 2,
    },
    {
        "id": "klu-sac-wellbeing",
        "name": "KLU SAC Health & Well-being Cell",
        "category": "CAMPUS_SUPPORT",
        "phoneNumber": "",
        "description": "Peer Wellness & Safe Life Desk.",
        "url": None,
        "displayOrder": 3,
    },
    {
        "id": "tele-manas",
        "name": "Tele-MANAS (Govt. of India 24/7 Mental Health Helpline)",
        "category": "HELPLINE",
        "phoneNumber": "14416 / 1800-891-4416",
        "description": "Government of India 24/7 mental health helpline.",
        "url": None,
        "displayOrder": 4,
    },
]
PRIVACY_THRESHOLD = 5
CAMPUS_TIME_ZONE = timezone(timedelta(hours=5, minutes=30), name="Asia/Kolkata")

NonEmptySessionId = Annotated[
    str, Field(strict=True, min_length=1, max_length=128)
]
PseudonymToken = Annotated[str, Field(strict=True, min_length=1, max_length=64)]
Pin = Annotated[str, Field(strict=True, pattern=r"^\d{3}$")]


class StrictRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class AttendanceVerifyRequest(StrictRequest):
    sessionId: NonEmptySessionId
    pseudonymToken: PseudonymToken
    pin: Pin


class TrainingCompleteRequest(StrictRequest):
    tier: str = Field(strict=True)


class FeedbackRequest(StrictRequest):
    sessionId: NonEmptySessionId | None = None
    rating: int = Field(strict=True, ge=1, le=5)
    barrierCode: str | None = Field(default=None, strict=True)
    focusTags: list[str] = Field(default_factory=list, max_length=7)
    comments: str | None = Field(default=None, strict=True, max_length=2000)


def _iso_datetime(value: datetime) -> str:
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.isoformat().replace("+00:00", "Z")


def _percentage(numerator: int, denominator: int) -> float | None:
    if denominator == 0:
        return None
    return math.floor((numerator / denominator) * 1000 + 0.5) / 10


def _empty_completion_counts() -> dict[str, int]:
    return {tier: 0 for tier in TRAINING_TIERS}


def _unlocked_tiers(counts: dict[str, int]) -> dict[str, bool]:
    return {
        "BEGINNER": True,
        "INTERMEDIATE": counts["BEGINNER"] >= 8,
        "ADVANCED": counts["INTERMEDIATE"] >= 8,
    }


def _campus_date(value: datetime) -> date:
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.astimezone(CAMPUS_TIME_ZONE).date()


def _training_consistency(completed_at: list[datetime]) -> dict[str, int]:
    active_days = sorted({_campus_date(value) for value in completed_at}, reverse=True)
    streak = 0
    today = datetime.now(timezone.utc).astimezone(CAMPUS_TIME_ZONE).date()
    if active_days and 0 <= (today - active_days[0]).days <= 1:
        expected_day = active_days[0]
        for active_day in active_days:
            if active_day != expected_day:
                break
            streak += 1
            expected_day -= timedelta(days=1)
    return {
        "totalSessionsCompleted": len(completed_at),
        "activeDays": len(active_days),
        "currentDayStreak": streak,
    }


def _serialize_step(row: Any) -> dict[str, Any]:
    return {
        "id": row["id"],
        "tier": row["tier"],
        "position": row["position"],
        "title": row["title"],
        "description": row["description"],
        "durationMinutes": row["durationMinutes"],
        "isWarmup": row["isWarmup"],
        "isMandatory": row["isMandatory"],
        "sourceNote": row["sourceNote"],
        "safetyNote": row["safetyNote"],
        "createdAt": _iso_datetime(row["createdAt"]),
        "updatedAt": _iso_datetime(row["updatedAt"]),
    }


app = FastAPI(title="Wellbeing 360 Python API", version="1.0.0")

allowed_origins = {"http://localhost:5173"}
for configured_origin in os.getenv("FRONTEND_URL", "").split(","):
    origin = configured_origin.strip().rstrip("/")
    if origin:
        allowed_origins.add(origin)

app.add_middleware(
    CORSMiddleware,
    allow_origins=sorted(allowed_origins),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def prevent_api_caching(request: Request, call_next):
    response: Response = await call_next(request)
    if request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    return response


@app.exception_handler(RequestValidationError)
async def validation_error_handler(
    _request: Request, exc: RequestValidationError
) -> JSONResponse:
    _ = _request
    return JSONResponse(
        status_code=400,
        content={
            "error": "Invalid request.",
            "details": [
                {
                    "loc": list(error["loc"]),
                    "msg": error["msg"],
                    "type": error["type"],
                }
                for error in exc.errors()
            ],
        },
        headers={"Cache-Control": "no-store"},
    )


@app.exception_handler(HTTPException)
async def http_error_handler(
    _request: Request, exc: HTTPException
) -> JSONResponse:
    _ = _request
    return JSONResponse(
        status_code=exc.status_code,
        content={"error": exc.detail},
        headers={**(exc.headers or {}), "Cache-Control": "no-store"},
    )


@api_router.post("/api/attendance/verify")
async def verify_attendance(
    body: AttendanceVerifyRequest,
    user: dict[str, str] = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    require_role(user, {"OPERATOR", "ADMIN"})
    async with db.begin():
        registration = (
            await db.execute(
                text(
                    'SELECT r."userId" FROM "Registration" AS r '
                    'JOIN "User" AS u ON u."id" = r."userId" '
                    'WHERE r."activitySessionId" = :session_id '
                    'AND r."status" = CAST(:status AS "RegistrationStatus") '
                    'AND u."pseudonymToken" = :pseudonym_token '
                    "LIMIT 1"
                ),
                {
                    "session_id": body.sessionId,
                    "status": "REGISTERED",
                    "pseudonym_token": body.pseudonymToken,
                },
            )
        ).mappings().first()

        if registration is None or not verify_check_in_code(
            body.sessionId, body.pseudonymToken, body.pin
        ):
            raise HTTPException(
                status_code=400,
                detail=(
                    "The token and PIN did not match a confirmed registration "
                    "for this session."
                ),
            )

        await db.execute(
            text(
                'INSERT INTO "AttendanceRecord" '
                '("id", "userId", "activitySessionId", "status", '
                '"markedById", "markedAt") '
                'VALUES (:id, :user_id, :session_id, '
                'CAST(:status AS "AttendanceStatus"), :marked_by_id, NOW()) '
                'ON CONFLICT ("userId", "activitySessionId") DO UPDATE SET '
                '"status" = EXCLUDED."status", '
                '"markedById" = EXCLUDED."markedById", '
                '"markedAt" = EXCLUDED."markedAt"'
            ),
            {
                "id": str(uuid.uuid4()),
                "user_id": registration["userId"],
                "session_id": body.sessionId,
                "status": "PRESENT",
                "marked_by_id": user["id"],
            },
        )
    return {"ok": True, "pseudonymToken": body.pseudonymToken}


@api_router.get("/api/training")
async def get_training(
    user: dict[str, str] = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    require_role(user, {"STUDENT"})
    steps = (
        await db.execute(
            text(
                'SELECT "id", "tier", "position", "title", "description", '
                '"durationMinutes", "isWarmup", "isMandatory", "sourceNote", '
                '"safetyNote", "createdAt", "updatedAt" '
                'FROM "TrainingStep" ORDER BY "tier" ASC, "position" ASC'
            )
        )
    ).mappings().all()
    grouped = (
        await db.execute(
            text(
                'SELECT "tier", COUNT(*) AS "count" FROM "TrainingCompletion" '
                'WHERE "userId" = :user_id GROUP BY "tier"'
            ),
            {"user_id": user["id"]},
        )
    ).mappings().all()
    completion_rows = (
        await db.execute(
            text(
                'SELECT "completedAt" FROM "TrainingCompletion" '
                'WHERE "userId" = :user_id ORDER BY "completedAt" DESC'
            ),
            {"user_id": user["id"]},
        )
    ).mappings().all()

    counts = _empty_completion_counts()
    for row in grouped:
        counts[row["tier"]] = row["count"]

    steps_by_tier = {tier: [] for tier in TRAINING_TIERS}
    for row in steps:
        steps_by_tier[row["tier"]].append(_serialize_step(row))

    completed_at = [row["completedAt"] for row in completion_rows]
    return {
        "programTitle": "Guided Yoga & Mobility Protocol (AYUSH / WHO Standards)",
        "stepsByTier": steps_by_tier,
        "completionCounts": counts,
        "unlockedTiers": _unlocked_tiers(counts),
        "consistency": _training_consistency(completed_at),
    }


@api_router.post("/api/training/complete")
async def complete_training(
    body: TrainingCompleteRequest,
    user: dict[str, str] = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    require_role(user, {"STUDENT"})
    if body.tier not in TRAINING_TIERS:
        raise HTTPException(status_code=400, detail="Invalid training tier.")

    async with db.begin():
        locked_user = await db.execute(
            text('SELECT "id" FROM "User" WHERE "id" = :user_id FOR UPDATE'),
            {"user_id": user["id"]},
        )
        if locked_user.first() is None:
            raise HTTPException(status_code=401, detail="Authentication required.")

        grouped = (
            await db.execute(
                text(
                    'SELECT "tier", COUNT(*) AS "count" '
                    'FROM "TrainingCompletion" WHERE "userId" = :user_id '
                    'GROUP BY "tier"'
                ),
                {"user_id": user["id"]},
            )
        ).mappings().all()
        counts = _empty_completion_counts()
        for row in grouped:
            counts[row["tier"]] = row["count"]

        if not _unlocked_tiers(counts)[body.tier]:
            raise HTTPException(
                status_code=403, detail="This training tier is still locked."
            )

        duration = (
            await db.execute(
                text(
                    'SELECT COALESCE(SUM("durationMinutes"), 0) AS "duration", '
                    'COUNT(*) AS "stepCount" FROM "TrainingStep" '
                    'WHERE "tier" = CAST(:tier AS "TrainingTier")'
                ),
                {"tier": body.tier},
            )
        ).mappings().one()
        if duration["stepCount"] == 0 or duration["duration"] == 0:
            raise HTTPException(
                status_code=409,
                detail="No training steps are configured for this tier.",
            )

        await db.execute(
            text(
                'INSERT INTO "TrainingCompletion" '
                '("id", "userId", "tier", "completedAt", "durationMinutes") '
                'VALUES (:id, :user_id, CAST(:tier AS "TrainingTier"), '
                "NOW(), :duration)"
            ),
            {
                "id": str(uuid.uuid4()),
                "user_id": user["id"],
                "tier": body.tier,
                "duration": duration["duration"],
            },
        )
        counts[body.tier] += 1
        result = {
            "ok": True,
            "completionCounts": counts,
            "unlockedTiers": _unlocked_tiers(counts),
        }
    return result


@api_router.post("/api/feedback", status_code=201)
async def submit_feedback(
    body: FeedbackRequest,
    user: dict[str, str] = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    require_role(user, {"STUDENT"})
    if body.barrierCode is not None and body.barrierCode not in BARRIER_CODES:
        raise HTTPException(status_code=400, detail="Invalid feedback.")
    if any(tag not in FEEDBACK_FOCUS_TAGS for tag in body.focusTags):
        raise HTTPException(status_code=400, detail="Invalid feedback.")

    async with db.begin():
        if body.sessionId is not None:
            session = await db.execute(
                text('SELECT "id" FROM "ActivitySession" WHERE "id" = :session_id'),
                {"session_id": body.sessionId},
            )
            if session.first() is None:
                raise HTTPException(status_code=404, detail="Activity session not found.")

        await db.execute(
            text(
                'INSERT INTO "Feedback" '
                '("id", "activitySessionId", "rating", "barrierCode", '
                '"focusTags", "comments", "submittedAt") '
                'VALUES (:id, :session_id, :rating, '
                'CAST(:barrier_code AS "BarrierCode"), '
                'CAST(:focus_tags AS "FeedbackFocusTag"[]), :comments, NOW())'
            ),
            {
                "id": str(uuid.uuid4()),
                "session_id": body.sessionId,
                "rating": body.rating,
                "barrier_code": body.barrierCode,
                "focus_tags": body.focusTags,
                "comments": body.comments,
            },
        )
    return {"ok": True}


@api_router.get("/api/feedback")
async def list_feedback(
    user: dict[str, str] = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    require_role(user, {"REVIEWER", "ADMIN"})
    rows = (
        await db.execute(
            text(
                'SELECT f."id", f."rating", f."focusTags", f."comments", '
                'f."submittedAt", COALESCE(s."title", '
                "'General platform experience') AS \"sessionTitle\" "
                'FROM "Feedback" AS f LEFT JOIN "ActivitySession" AS s '
                'ON s."id" = f."activitySessionId" '
                'ORDER BY f."submittedAt" DESC LIMIT 100'
            )
        )
    ).mappings().all()
    return [
        {
            "id": row["id"],
            "rating": row["rating"],
            "focusTags": row["focusTags"],
            "comments": row["comments"],
            "submittedAt": _iso_datetime(row["submittedAt"]),
            "sessionTitle": row["sessionTitle"],
        }
        for row in rows
    ]


@api_router.get("/api/resources")
async def get_resources(
    user: dict[str, str] = Depends(get_current_user),
    category: str | None = None,
):
    require_role(user, ROLE_VALUES)
    categories = {resource["category"] for resource in RESOURCE_LIBRARY}
    if category and category != "ALL" and category not in categories:
        raise HTTPException(status_code=400, detail="Invalid resource category.")
    learning = [
        {
            **item,
            "resourceType": "EDUCATIONAL",
            "nonClinical": True,
            "phoneNumber": "",
            "url": None,
            "displayOrder": index,
        }
        for index, item in enumerate(RESOURCE_LIBRARY)
        if not category or category == "ALL" or item["category"] == category
    ]
    contacts = [
        {**item, "resourceType": "CONTACT"}
        for item in HELP_CONTACTS
    ]
    return learning + contacts


@api_router.get("/api/reviewer/metrics")
async def reviewer_metrics(
    user: dict[str, str] = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    require_role(user, {"REVIEWER", "ADMIN"})

    totals = (
        await db.execute(
            text(
                'SELECT '
                '(SELECT COUNT(*) FROM "ActivitySession") AS "totalSessions", '
                '(SELECT COUNT(*) FROM "Registration" '
                ' WHERE "status" = CAST(:confirmed AS "RegistrationStatus")) '
                ' AS "totalConfirmedRegistrations", '
                '(SELECT COUNT(*) FROM "AttendanceRecord" '
                ' WHERE "status" = CAST(:present AS "AttendanceStatus")) '
                ' AS "totalAttended", '
                '(SELECT COUNT(DISTINCT "userId") FROM "AttendanceRecord" '
                ' WHERE "status" = CAST(:present AS "AttendanceStatus")) '
                ' AS "distinctAttendees", '
                '(SELECT COUNT(*) FROM ('
                ' SELECT "userId" FROM "AttendanceRecord" '
                ' WHERE "status" = CAST(:present AS "AttendanceStatus") '
                ' GROUP BY "userId" HAVING COUNT(*) >= 2'
                ') AS repeat_users) AS "repeatAttendees"'
            ),
            {"confirmed": "REGISTERED", "present": "PRESENT"},
        )
    ).mappings().one()
    feedback = (
        await db.execute(
            text(
                'SELECT AVG("rating") AS "averageRating", COUNT(*) AS "count" '
                'FROM "Feedback"'
            )
        )
    ).mappings().one()
    by_category = (
        await db.execute(
            text(
                'SELECT s."category", '
                'COUNT(DISTINCT r."id") FILTER (WHERE r."status" = '
                'CAST(:confirmed AS "RegistrationStatus")) AS "confirmed", '
                'COUNT(DISTINCT a."id") FILTER (WHERE a."status" = '
                'CAST(:present AS "AttendanceStatus")) AS "attended", '
                'COUNT(DISTINCT a."userId") FILTER (WHERE a."status" = '
                'CAST(:present AS "AttendanceStatus")) AS "distinctAttendees" '
                'FROM "ActivitySession" AS s '
                'LEFT JOIN "Registration" AS r '
                'ON r."activitySessionId" = s."id" '
                'LEFT JOIN "AttendanceRecord" AS a '
                'ON a."activitySessionId" = s."id" '
                'GROUP BY s."category"'
            ),
            {"confirmed": "REGISTERED", "present": "PRESENT"},
        )
    ).mappings().all()
    barriers = (
        await db.execute(
            text(
                'SELECT "barrierCode", COUNT(*) AS "count" FROM "Feedback" '
                'WHERE "barrierCode" IS NOT NULL GROUP BY "barrierCode"'
            )
        )
    ).mappings().all()

    total_sessions = totals["totalSessions"]
    confirmed_total = totals["totalConfirmedRegistrations"]
    attended_total = totals["totalAttended"]
    distinct_attendees = totals["distinctAttendees"]
    repeat_attendees = totals["repeatAttendees"]
    category_values = {
        row["category"]: row for row in by_category
    }

    attendance_by_category = []
    for category in ACTIVITY_CATEGORIES:
        data = category_values.get(category)
        attendee_count = data["distinctAttendees"] if data is not None else 0
        suppressed = attendee_count < PRIVACY_THRESHOLD
        attendance_by_category.append(
            {
                "category": category,
                "confirmed": (
                    data["confirmed"] if data is not None and not suppressed else None
                ),
                "attended": (
                    data["attended"] if data is not None and not suppressed else None
                ),
                "suppressed": suppressed,
            }
        )

    barrier_breakdown: list[dict[str, Any]] = []
    if distinct_attendees >= PRIVACY_THRESHOLD:
        suppressed_barrier_count = 0
        visible_barriers: dict[str, int] = {}
        for row in barriers:
            if row["count"] < PRIVACY_THRESHOLD:
                suppressed_barrier_count += row["count"]
            else:
                visible_barriers[row["barrierCode"]] = row["count"]

        if suppressed_barrier_count:
            if "OTHER" in visible_barriers:
                visible_barriers["OTHER"] += suppressed_barrier_count
            elif suppressed_barrier_count >= PRIVACY_THRESHOLD:
                visible_barriers["OTHER"] = suppressed_barrier_count

        barrier_breakdown = [
            {"barrierCode": code, "count": visible_barriers[code]}
            for code in BARRIER_CODES
            if code in visible_barriers
        ]

    average_rating = feedback["averageRating"]
    return {
        "totalSessions": total_sessions,
        "totalConfirmedRegistrations": confirmed_total,
        "totalAttended": attended_total,
        "registrationToAttendanceRate": _percentage(attended_total, confirmed_total),
        "repeatParticipationRate": (
            None
            if distinct_attendees < PRIVACY_THRESHOLD
            else _percentage(repeat_attendees, distinct_attendees)
        ),
        "averageRating": (
            float(average_rating) if average_rating is not None else None
        ),
        "totalFeedbackCount": feedback["count"],
        "attendanceByCategory": attendance_by_category,
        "barrierBreakdown": barrier_breakdown,
    }


app.include_router(api_router)
