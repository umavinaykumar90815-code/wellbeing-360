from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import re
import time
from typing import Any

from fastapi import Depends, HTTPException, Request
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_db

SESSION_COOKIE_NAME = "wellbeing360_session"
CHECK_IN_BUCKET_SECONDS = 60


def auth_secret() -> bytes:
    secret = os.getenv("AUTH_SECRET")
    if secret is None or len(secret.encode("utf-8")) < 32:
        raise RuntimeError("AUTH_SECRET must be set to at least 32 bytes.")
    return secret.encode("utf-8")


def decode_session_token(token: str) -> dict[str, Any] | None:
    parts = token.split(".")
    if len(parts) != 2:
        return None

    encoded_payload, supplied_signature = parts
    if (
        not encoded_payload
        or not supplied_signature
        or re.fullmatch(r"[A-Za-z0-9_-]+", encoded_payload) is None
        or re.fullmatch(r"[A-Za-z0-9_-]+", supplied_signature) is None
    ):
        return None

    expected_signature = base64.urlsafe_b64encode(
        hmac.new(
            auth_secret(),
            encoded_payload.encode("ascii"),
            hashlib.sha256,
        ).digest()
    ).rstrip(b"=").decode("ascii")
    if not hmac.compare_digest(supplied_signature, expected_signature):
        return None

    try:
        payload_bytes = base64.urlsafe_b64decode(
            encoded_payload + "=" * (-len(encoded_payload) % 4)
        )
        payload = json.loads(payload_bytes.decode("utf-8"))
    except (ValueError, UnicodeDecodeError, json.JSONDecodeError):
        return None

    if not isinstance(payload, dict):
        return None
    user_id = payload.get("userId")
    expires_at = payload.get("expiresAt")
    nonce = payload.get("nonce")
    if (
        not isinstance(user_id, str)
        or not user_id
        or isinstance(expires_at, bool)
        or not isinstance(expires_at, int)
        or expires_at > 9_007_199_254_740_991
        or expires_at <= int(time.time())
        or not isinstance(nonce, str)
        or not nonce
    ):
        return None
    return payload


async def get_current_user(
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> dict[str, str]:
    authorization = request.headers.get("authorization")
    if authorization is not None:
        scheme, separator, credentials = authorization.partition(" ")
        token = (
            credentials.strip()
            if separator and scheme.lower() == "bearer"
            else ""
        )
    else:
        token = request.cookies.get(SESSION_COOKIE_NAME, "")

    if not token:
        raise HTTPException(status_code=401, detail="Authentication required.")

    payload = decode_session_token(token)
    if payload is None:
        raise HTTPException(status_code=401, detail="Authentication required.")

    row = (
        await db.execute(
            text(
                'SELECT "id", "email", "role" FROM "User" '
                'WHERE "id" = :user_id'
            ),
            {"user_id": payload["userId"]},
        )
    ).mappings().first()
    await db.commit()
    if row is None:
        raise HTTPException(status_code=401, detail="Authentication required.")
    return {"id": row["id"], "email": row["email"], "role": row["role"]}


def require_role(
    user: dict[str, str], allowed_roles: set[str] | frozenset[str]
) -> None:
    if user["role"] not in allowed_roles:
        raise HTTPException(
            status_code=403,
            detail="You are not authorized to perform this action.",
        )


def check_in_code(
    session_id: str,
    pseudonym_token: str,
    bucket: int,
) -> str:
    message = (
        f"wellbeing360-checkin-v1\n{session_id}\n"
        f"{pseudonym_token}\n{bucket}"
    )
    digest = hmac.new(auth_secret(), message.encode("utf-8"), hashlib.sha256).digest()
    return f"{int.from_bytes(digest[:4], 'big') % 1000:03d}"


def verify_check_in_code(
    session_id: str,
    pseudonym_token: str,
    supplied_pin: str,
    now: float | None = None,
) -> bool:
    if re.fullmatch(r"\d{3}", supplied_pin) is None:
        return False
    current_bucket = int(time.time() if now is None else now) // CHECK_IN_BUCKET_SECONDS
    supplied = supplied_pin.encode("ascii")
    return any(
        hmac.compare_digest(
            supplied,
            check_in_code(session_id, pseudonym_token, bucket).encode("ascii"),
        )
        for bucket in (current_bucket, current_bucket - 1)
    )
