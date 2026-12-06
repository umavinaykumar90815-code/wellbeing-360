from __future__ import annotations

import os
from collections.abc import AsyncIterator
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from dotenv import load_dotenv
from sqlalchemy.ext.asyncio import (
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

load_dotenv()


def database_url() -> str:
    raw_url = os.getenv("DATABASE_URL", "").strip()
    if not raw_url:
        raise RuntimeError("DATABASE_URL must be set.")

    parsed = urlsplit(raw_url)
    scheme = parsed.scheme.lower()
    if scheme in {"postgres", "postgresql"}:
        scheme = "postgresql+asyncpg"
    elif scheme != "postgresql+asyncpg":
        raise RuntimeError("DATABASE_URL must use PostgreSQL.")

    query = parse_qsl(parsed.query, keep_blank_values=True)
    ssl_mode: str | None = None
    normalized_query: list[tuple[str, str]] = []
    for key, value in query:
        if key.lower() == "sslmode":
            ssl_mode = value.lower()
        else:
            normalized_query.append((key, value))

    if ssl_mode is not None and not any(
        key.lower() == "ssl" for key, _ in normalized_query
    ):
        if ssl_mode not in {
            "disable",
            "allow",
            "prefer",
            "require",
            "verify-ca",
            "verify-full",
        }:
            raise RuntimeError("DATABASE_URL contains an unsupported sslmode.")
        normalized_query.append(("ssl", ssl_mode))

    return urlunsplit(
        (
            scheme,
            parsed.netloc,
            parsed.path,
            urlencode(normalized_query, doseq=True),
            parsed.fragment,
        )
    )


engine = create_async_engine(
    database_url(),
    pool_pre_ping=True,
    pool_recycle=300,
)
SessionFactory = async_sessionmaker(engine, expire_on_commit=False)


async def get_db() -> AsyncIterator[AsyncSession]:
    async with SessionFactory() as session:
        yield session
