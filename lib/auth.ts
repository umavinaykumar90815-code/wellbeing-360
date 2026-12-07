import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { Role } from "@/app/generated/prisma/client";
import {
  SESSION_COOKIE_NAME,
  SESSION_DURATION_SECONDS,
} from "@/lib/constants";
import { prisma } from "@/lib/prisma";

export interface AuthenticatedUser {
  id: string;
  email: string;
  role: Role;
  pseudonymToken: string | null;
  active: boolean;
}

interface SessionPayload {
  userId: string;
  expiresAt: number;
  nonce: string;
}

export class AuthError extends Error {
  constructor(
    public readonly status: 401 | 403,
    message: string,
  ) {
    super(message);
    this.name = "AuthError";
  }
}

function getAuthSecret(): string {
  const secret = process.env.AUTH_SECRET;

  if (!secret || Buffer.byteLength(secret) < 32) {
    throw new Error("AUTH_SECRET must be set to at least 32 bytes.");
  }

  return secret;
}

function signPayload(payload: string): string {
  return createHmac("sha256", getAuthSecret())
    .update(payload)
    .digest("base64url");
}

function createToken(userId: string, expiresAt: number): string {
  const payload = Buffer.from(
    JSON.stringify({
      userId,
      expiresAt,
      nonce: randomBytes(16).toString("base64url"),
    } satisfies SessionPayload),
  ).toString("base64url");

  return `${payload}.${signPayload(payload)}`;
}

function readToken(token: string): SessionPayload | null {
  const [encodedPayload, signature, ...extraParts] = token.split(".");

  if (
    !encodedPayload ||
    !signature ||
    extraParts.length > 0 ||
    !/^[A-Za-z0-9_-]+$/.test(encodedPayload) ||
    !/^[A-Za-z0-9_-]+$/.test(signature)
  ) {
    return null;
  }

  const expectedSignature = signPayload(encodedPayload);
  const actual = Buffer.from(signature);
  const expected = Buffer.from(expectedSignature);

  if (
    actual.length !== expected.length ||
    !timingSafeEqual(actual, expected)
  ) {
    return null;
  }

  let payload: unknown;

  try {
    payload = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8"),
    );
  } catch {
    return null;
  }

  if (
    typeof payload !== "object" ||
    payload === null ||
    !("userId" in payload) ||
    typeof payload.userId !== "string" ||
    payload.userId.length === 0 ||
    !("expiresAt" in payload) ||
    typeof payload.expiresAt !== "number" ||
    !Number.isSafeInteger(payload.expiresAt) ||
    !("nonce" in payload) ||
    typeof payload.nonce !== "string" ||
    payload.nonce.length === 0 ||
    payload.expiresAt <= Math.floor(Date.now() / 1000)
  ) {
    return null;
  }

  return payload as SessionPayload;
}

function isDatabaseUnreachable(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P1001"
  );
}

export async function createSessionCookie(userId: string): Promise<void> {
  const expiresAt = Math.floor(Date.now() / 1000) + SESSION_DURATION_SECONDS;
  const cookieStore = await cookies();

  cookieStore.set(
    SESSION_COOKIE_NAME,
    createToken(userId, expiresAt),
    {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: SESSION_DURATION_SECONDS,
      expires: new Date(expiresAt * 1000),
    },
  );
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();

  cookieStore.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
    expires: new Date(0),
  });
}

export async function getCurrentUser(): Promise<AuthenticatedUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (!token) {
    return null;
  }

  const payload = readToken(token);

  if (!payload) {
    return null;
  }

  const findUser = () =>
    prisma.user.findUnique({
      where: { id: payload.userId },
      select: {
        id: true,
        email: true,
        role: true,
        pseudonymToken: true,
        active: true,
      },
    });

  try {
    return await findUser();
  } catch (error) {
    if (!isDatabaseUnreachable(error)) {
      console.error("[auth] Failed to load the current user from the database.");
      return null;
    }
  }

  await new Promise((resolve) => setTimeout(resolve, 800));

  try {
    return await findUser();
  } catch {
    console.error("[auth] Failed to load the current user from the database.");
    return null;
  }
}

export async function requireRole(
  allowedRoles: Role[],
): Promise<AuthenticatedUser> {
  const user = await getCurrentUser();

  if (!user) {
    throw new AuthError(401, "Authentication required.");
  }

  if (!user.active) {
    throw new AuthError(403, "Account is deactivated. Contact the administrator.");
  }

  if (!allowedRoles.includes(user.role)) {
    throw new AuthError(403, "You are not authorized to perform this action.");
  }

  return user;
}
