import {
  AttendanceStatus,
  Prisma,
  RegistrationStatus,
  Role,
} from "@/app/generated/prisma/client";
import { AuthError, requireRole } from "@/lib/auth";
import { checkInCodeExpiresAt, createCheckInCode } from "@/lib/checkin-code";
import { prisma } from "@/lib/prisma";
import { cancelRegistration } from "@/lib/registration-actions";
import { registrationActionSchema } from "@/lib/validators";
import { NextResponse } from "next/server";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

export async function GET() {
  let user;

  try {
    user = await requireRole([Role.STUDENT]);
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status, headers: NO_STORE_HEADERS },
      );
    }
    throw error;
  }

  const registrations = await prisma.registration.findMany({
    where: { userId: user.id },
    orderBy: { activitySession: { startsAt: "desc" } },
    select: {
      id: true,
      status: true,
      waitlistPosition: true,
      registeredAt: true,
      activitySession: {
        select: {
          id: true,
          title: true,
          category: true,
          startsAt: true,
          durationMinutes: true,
          location: true,
        },
      },
      activitySessionId: true,
    },
  });
  const attendance = await prisma.attendanceRecord.findMany({
    where: {
      userId: user.id,
      activitySessionId: { in: registrations.map(({ activitySessionId }) => activitySessionId) },
    },
    select: { activitySessionId: true, status: true, markedAt: true },
  });
  const attendanceBySession = new Map(
    attendance.map((record) => [record.activitySessionId, record]),
  );
  const checkedAt = Date.now();

  return NextResponse.json(
    registrations.map((registration) => {
      const checkIn = attendanceBySession.get(registration.activitySessionId);
      const status =
        checkIn?.status === AttendanceStatus.PRESENT
          ? "ATTENDED"
          : registration.status;
      const isUpcoming =
        registration.activitySession.startsAt.getTime() > checkedAt;

      return {
        id: registration.id,
        status,
        waitlistPosition: registration.waitlistPosition,
        registeredAt: registration.registeredAt,
        checkedInAt:
          checkIn?.status === AttendanceStatus.PRESENT ? checkIn.markedAt : null,
        activitySession: registration.activitySession,
        checkInPass:
          registration.status === RegistrationStatus.REGISTERED &&
          isUpcoming &&
          user.pseudonymToken
            ? {
                pseudonymToken: user.pseudonymToken,
                pin: createCheckInCode(
                  registration.activitySessionId,
                  user.pseudonymToken,
                  checkedAt,
                ),
                expiresAt: checkInCodeExpiresAt(checkedAt),
              }
            : null,
      };
    }),
    { headers: NO_STORE_HEADERS },
  );
}

async function parseSessionId(request: Request) {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return {
      error: NextResponse.json(
        { error: "Request body must be valid JSON." },
        { status: 400, headers: NO_STORE_HEADERS },
      ),
    };
  }

  const parsed = registrationActionSchema.safeParse(body);
  if (!parsed.success) {
    return {
      error: NextResponse.json(
        { error: "Invalid session ID.", details: parsed.error.issues },
        { status: 400, headers: NO_STORE_HEADERS },
      ),
    };
  }

  return { sessionId: parsed.data.sessionId };
}

async function runSerializable<T>(
  operation: (transaction: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await prisma.$transaction(operation, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        (error.code === "P2034" || error.code === "P2002") &&
        attempt < 2
      ) {
        continue;
      }
      throw error;
    }
  }

  throw new Error("Unable to complete registration transaction.");
}

export async function POST(request: Request) {
  let user;

  try {
    user = await requireRole([Role.STUDENT]);
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status, headers: NO_STORE_HEADERS },
      );
    }
    throw error;
  }

  const parsed = await parseSessionId(request);
  if (parsed.error) return parsed.error;

  const result = await runSerializable(async (transaction) => {
    const activitySession = await transaction.activitySession.findUnique({
      where: { id: parsed.sessionId },
      select: { id: true, capacity: true },
    });

    if (!activitySession) {
      return { kind: "not_found" as const };
    }

    const existing = await transaction.registration.findUnique({
      where: {
        userId_activitySessionId: {
          userId: user.id,
          activitySessionId: parsed.sessionId,
        },
      },
      select: { id: true, status: true },
    });

    if (
      existing &&
      existing.status !== RegistrationStatus.CANCELLED
    ) {
      return { kind: "duplicate" as const };
    }

    const registeredCount = await transaction.registration.count({
      where: {
        activitySessionId: parsed.sessionId,
        status: RegistrationStatus.REGISTERED,
      },
    });

    if (registeredCount < activitySession.capacity) {
      const registration = existing
        ? await transaction.registration.update({
            where: { id: existing.id },
            data: {
              status: RegistrationStatus.REGISTERED,
              waitlistPosition: null,
              registeredAt: new Date(),
            },
            select: { id: true, status: true, waitlistPosition: true },
          })
        : await transaction.registration.create({
            data: {
              userId: user.id,
              activitySessionId: parsed.sessionId,
              status: RegistrationStatus.REGISTERED,
              waitlistPosition: null,
            },
            select: { id: true, status: true, waitlistPosition: true },
          });

      return { kind: "registered" as const, registration };
    }

    const { _max } = await transaction.registration.aggregate({
      where: {
        activitySessionId: parsed.sessionId,
        status: RegistrationStatus.WAITLISTED,
      },
      _max: { waitlistPosition: true },
    });
    const waitlistPosition = (_max.waitlistPosition ?? 0) + 1;

    const registration = existing
      ? await transaction.registration.update({
          where: { id: existing.id },
          data: {
            status: RegistrationStatus.WAITLISTED,
            waitlistPosition,
            registeredAt: new Date(),
          },
          select: { id: true, status: true, waitlistPosition: true },
        })
      : await transaction.registration.create({
          data: {
            userId: user.id,
            activitySessionId: parsed.sessionId,
            status: RegistrationStatus.WAITLISTED,
            waitlistPosition,
          },
          select: { id: true, status: true, waitlistPosition: true },
        });

    return { kind: "registered" as const, registration };
  });

  if (result.kind === "not_found") {
    return NextResponse.json(
      { error: "Activity session not found." },
      { status: 404, headers: NO_STORE_HEADERS },
    );
  }

  if (result.kind === "duplicate") {
    return NextResponse.json(
      { error: "You already have an active registration for this session." },
      { status: 409, headers: NO_STORE_HEADERS },
    );
  }

  return NextResponse.json(result.registration, {
    status: 201,
    headers: NO_STORE_HEADERS,
  });
}

export async function DELETE(request: Request) {
  let user;

  try {
    user = await requireRole([Role.STUDENT]);
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status, headers: NO_STORE_HEADERS },
      );
    }
    throw error;
  }

  const parsed = await parseSessionId(request);
  if (parsed.error) return parsed.error;

  const cancelled = await cancelRegistration(user.id, {
    sessionId: parsed.sessionId,
  });

  if (!cancelled) {
    return NextResponse.json(
      { error: "Active registration not found." },
      { status: 404, headers: NO_STORE_HEADERS },
    );
  }

  return NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS });
}
