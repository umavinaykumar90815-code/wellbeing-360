import { randomUUID } from "node:crypto";
import {
  ActivityCategory,
  RegistrationStatus,
  Role,
} from "@/app/generated/prisma/client";
import { AuthError, requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  checkInCodeExpiresAt,
  createCheckInCode,
} from "@/lib/checkin-code";
import { createSessionSchema } from "@/lib/validators";
import { NextResponse } from "next/server";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };
const ACTIVE_REGISTRATION_STATUSES = [
  RegistrationStatus.REGISTERED,
  RegistrationStatus.WAITLISTED,
];

export async function GET(request: Request) {
  let user;

  try {
    user = await requireRole([
      Role.STUDENT,
      Role.OPERATOR,
      Role.REVIEWER,
      Role.ADMIN,
    ]);
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status, headers: NO_STORE_HEADERS },
      );
    }
    throw error;
  }

  const categoryParam = new URL(request.url).searchParams.get("category");
  let category: ActivityCategory | undefined;

  if (categoryParam) {
    const parsedCategory = Object.values(ActivityCategory).find(
      (value) => value === categoryParam,
    );
    if (!parsedCategory) {
      return NextResponse.json(
        { error: "Invalid activity category." },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }
    category = parsedCategory;
  }

  const sessions = await prisma.activitySession.findMany({
    where: category ? { category } : undefined,
    orderBy: { startsAt: "asc" },
    select: {
      id: true,
      title: true,
      description: true,
      category: true,
      startsAt: true,
      durationMinutes: true,
      capacity: true,
      location: true,
      registrations: {
        where: { status: { in: ACTIVE_REGISTRATION_STATUSES } },
        select: {
          userId: true,
          status: true,
          waitlistPosition: true,
        },
      },
    },
  });

  const checkInCheckedAt = Date.now();

  return NextResponse.json(
    sessions.map(({ registrations, ...session }) => {
      const registeredCount = registrations.filter(
        (registration) => registration.status === RegistrationStatus.REGISTERED,
      ).length;
      const waitlistCount = registrations.filter(
        (registration) => registration.status === RegistrationStatus.WAITLISTED,
      ).length;
      const userRegistration =
        user.role === Role.STUDENT
          ? registrations.find(
              (registration) => registration.userId === user.id,
            )
          : undefined;
      const checkInPass =
        user.role === Role.STUDENT &&
        userRegistration?.status === RegistrationStatus.REGISTERED &&
        session.startsAt.getTime() > checkInCheckedAt &&
        user.pseudonymToken
          ? {
              pseudonymToken: user.pseudonymToken,
              pin: createCheckInCode(
                session.id,
                user.pseudonymToken,
                checkInCheckedAt,
              ),
              expiresAt: checkInCodeExpiresAt(checkInCheckedAt),
            }
          : null;

      return {
        ...session,
        registeredCount,
        confirmedCount: registeredCount,
        waitlistCount,
        spotsRemaining: Math.max(session.capacity - registeredCount, 0),
        ...(user.role === Role.STUDENT
          ? {
              userRegistration: userRegistration
                ? {
                    status: userRegistration.status,
                    waitlistPosition: userRegistration.waitlistPosition,
                  }
                : null,
              checkInPass,
            }
          : {}),
      };
    }),
    { headers: NO_STORE_HEADERS },
  );
}

export async function POST(request: Request) {
  let user;

  try {
    user = await requireRole([Role.OPERATOR, Role.ADMIN]);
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

  const parsed = createSessionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid session details.", details: parsed.error.issues },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const input = parsed.data;
  const slugBase =
    input.title
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "activity";

  const created = await prisma.activitySession.create({
    data: {
      slug: `${slugBase}-${randomUUID().slice(0, 8)}`,
      title: input.title,
      description: input.description,
      category: input.category,
      location: input.venue,
      capacity: input.capacity,
      startsAt: new Date(`${input.sessionDate}T${input.startTime}:00+05:30`),
      durationMinutes: input.durationMins,
      createdById: user.id,
    },
    select: {
      id: true,
      title: true,
      description: true,
      category: true,
      location: true,
      capacity: true,
      startsAt: true,
      durationMinutes: true,
    },
  });

  return NextResponse.json(created, {
    status: 201,
    headers: NO_STORE_HEADERS,
  });
}
