import {
  AttendanceStatus,
  RegistrationStatus,
  Role,
} from "@/app/generated/prisma/client";
import { AuthError, requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { bulkAttendanceSchema } from "@/lib/validators";
import { NextResponse } from "next/server";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };
const OPERATOR_ROLES = [Role.OPERATOR, Role.ADMIN];

export async function GET(request: Request) {
  try {
    await requireRole(OPERATOR_ROLES);
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status, headers: NO_STORE_HEADERS },
      );
    }
    throw error;
  }

  const sessionId = new URL(request.url).searchParams.get("sessionId")?.trim();
  if (!sessionId) {
    return NextResponse.json(
      { error: "sessionId is required." },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const session = await prisma.activitySession.findUnique({
    where: { id: sessionId },
    select: {
      id: true,
      title: true,
      category: true,
      startsAt: true,
      durationMinutes: true,
      capacity: true,
      location: true,
      registrations: {
        where: { status: RegistrationStatus.REGISTERED },
        orderBy: { registeredAt: "asc" },
        select: {
          id: true,
          userId: true,
          user: { select: { pseudonymToken: true } },
        },
      },
      attendance: {
        where: { status: AttendanceStatus.PRESENT },
        select: { userId: true },
      },
    },
  });

  if (!session) {
    return NextResponse.json(
      { error: "Activity session not found." },
      { status: 404, headers: NO_STORE_HEADERS },
    );
  }

  const attendedUserIds = new Set(
    session.attendance.map(({ userId }) => userId),
  );

  return NextResponse.json(
    {
      session: {
        id: session.id,
        title: session.title,
        category: session.category,
        startsAt: session.startsAt,
        durationMinutes: session.durationMinutes,
        capacity: session.capacity,
        location: session.location,
      },
      roster: session.registrations.map((registration) => ({
        registrationId: registration.id,
        pseudonymToken: registration.user.pseudonymToken,
        attended: attendedUserIds.has(registration.userId),
      })),
    },
    { headers: NO_STORE_HEADERS },
  );
}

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

  const parsed = bulkAttendanceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid attendance payload.", details: parsed.error.issues },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const result = await prisma.$transaction(async (transaction) => {
    const registrationIds = parsed.data.records.map(
      ({ registrationId }) => registrationId,
    );
    const registrations = await transaction.registration.findMany({
      where: {
        id: { in: registrationIds },
        activitySessionId: parsed.data.sessionId,
        status: RegistrationStatus.REGISTERED,
      },
      select: { id: true, userId: true, activitySessionId: true },
    });

    if (registrations.length !== parsed.data.records.length) {
      return { kind: "invalid_roster" as const };
    }

    const userIdByRegistrationId = new Map(
      registrations.map(({ id, userId }) => [id, userId]),
    );

    for (const record of parsed.data.records) {
      const userId = userIdByRegistrationId.get(record.registrationId);
      if (!userId) {
        return { kind: "invalid_roster" as const };
      }

      await transaction.attendanceRecord.upsert({
        where: {
          userId_activitySessionId: {
            userId,
            activitySessionId: parsed.data.sessionId,
          },
        },
        update: {
          status: record.attended
            ? AttendanceStatus.PRESENT
            : AttendanceStatus.ABSENT,
          markedById: operator.id,
          markedAt: new Date(),
        },
        create: {
          userId,
          activitySessionId: parsed.data.sessionId,
          status: record.attended
            ? AttendanceStatus.PRESENT
            : AttendanceStatus.ABSENT,
          markedById: operator.id,
        },
      });
    }

    return { kind: "saved" as const, savedCount: registrations.length };
  });

  if (result.kind === "invalid_roster") {
    return NextResponse.json(
      { error: "Every registration must be confirmed and belong to this session." },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  return NextResponse.json(
    { ok: true, savedCount: result.savedCount },
    { headers: NO_STORE_HEADERS },
  );
}
