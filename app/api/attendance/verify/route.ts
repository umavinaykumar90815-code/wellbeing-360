import {
  AttendanceStatus,
  RegistrationStatus,
  Role,
} from "@/app/generated/prisma/client";
import { AuthError, requireRole } from "@/lib/auth";
import { verifyCheckInCode } from "@/lib/checkin-code";
import { prisma } from "@/lib/prisma";
import { verifyCheckInSchema } from "@/lib/validators";
import { NextResponse } from "next/server";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };
const OPERATOR_ROLES = [Role.OPERATOR, Role.ADMIN];

export async function POST(request: Request) {
  let operator;

  try {
    operator = await requireRole(OPERATOR_ROLES);
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status, headers: NO_STORE_HEADERS },
      );
    }
    throw error;
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON." },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const parsed = verifyCheckInSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Enter a session, student token, and three-digit PIN." },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const result = await prisma.$transaction(async (transaction) => {
    const registration = await transaction.registration.findFirst({
      where: {
        activitySessionId: parsed.data.sessionId,
        status: RegistrationStatus.REGISTERED,
        user: { is: { pseudonymToken: parsed.data.pseudonymToken } },
      },
      select: {
        userId: true,
      },
    });

    if (
      !registration ||
      !verifyCheckInCode(
        parsed.data.sessionId,
        parsed.data.pseudonymToken,
        parsed.data.pin,
      )
    ) {
      return false;
    }

    await transaction.attendanceRecord.upsert({
      where: {
        userId_activitySessionId: {
          userId: registration.userId,
          activitySessionId: parsed.data.sessionId,
        },
      },
      update: {
        status: AttendanceStatus.PRESENT,
        markedById: operator.id,
        markedAt: new Date(),
      },
      create: {
        userId: registration.userId,
        activitySessionId: parsed.data.sessionId,
        status: AttendanceStatus.PRESENT,
        markedById: operator.id,
      },
    });

    return true;
  });

  if (!result) {
    return NextResponse.json(
      { error: "The token and PIN did not match a confirmed registration for this session." },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  return NextResponse.json(
    { ok: true, pseudonymToken: parsed.data.pseudonymToken },
    { headers: NO_STORE_HEADERS },
  );
}
