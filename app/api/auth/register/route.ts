import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { Role } from "@/app/generated/prisma/client";
import { createSessionCookie } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { registerSchema } from "@/lib/validators";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };
const DUPLICATE_EMAIL_MESSAGE = "An account with this email already exists.";

function isUniqueConstraintViolation(
  error: unknown,
): error is { code: "P2002" } {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}

export async function POST(request: Request) {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON." },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const result = registerSchema.safeParse(body);

  if (!result.success) {
    return NextResponse.json(
      {
        error: "Please correct the registration details.",
        details: result.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const passwordHash = await bcrypt.hash(result.data.password, 12);
  let user;

  try {
    user = await prisma.user.create({
      data: {
        fullName: result.data.fullName,
        email: result.data.email,
        passwordHash,
        role: Role.STUDENT,
        active: true,
      },
      select: {
        id: true,
        email: true,
        role: true,
        pseudonymToken: true,
      },
    });
  } catch (error) {
    if (isUniqueConstraintViolation(error)) {
      return NextResponse.json(
        { message: DUPLICATE_EMAIL_MESSAGE },
        { status: 409, headers: NO_STORE_HEADERS },
      );
    }

    console.error("[auth/register] Database operation failed.");
    return NextResponse.json(
      { error: "Unable to create your account. Please retry in a moment." },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }

  await createSessionCookie(user.id);

  return NextResponse.json(
    {
      id: user.id,
      email: user.email,
      role: user.role,
      pseudonymToken: user.pseudonymToken,
    },
    { headers: NO_STORE_HEADERS },
  );
}
