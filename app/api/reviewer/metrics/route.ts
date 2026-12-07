import {
  ActivityCategory,
  AttendanceStatus,
  BarrierCode,
  RegistrationStatus,
  Role,
} from "@/app/generated/prisma/client";
import { AuthError, requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };
const PRIVACY_THRESHOLD = 5;

function percentage(numerator: number, denominator: number): number | null {
  if (denominator === 0) return null;
  return Math.round((numerator / denominator) * 1000) / 10;
}

export async function GET() {
  try {
    await requireRole([Role.REVIEWER, Role.ADMIN]);
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status, headers: NO_STORE_HEADERS },
      );
    }
    throw error;
  }

  const [
    totalSessions,
    totalConfirmedRegistrations,
    totalAttended,
    attendeesByUser,
    feedbackAggregate,
    sessionsByCategory,
    barriers,
  ] = await Promise.all([
    prisma.activitySession.count(),
    prisma.registration.count({
      where: { status: RegistrationStatus.REGISTERED },
    }),
    prisma.attendanceRecord.count({
      where: { status: AttendanceStatus.PRESENT },
    }),
    prisma.attendanceRecord.groupBy({
      by: ["userId"],
      where: { status: AttendanceStatus.PRESENT },
      _count: { _all: true },
    }),
    prisma.feedback.aggregate({
      _avg: { rating: true },
      _count: { _all: true },
    }),
    prisma.activitySession.findMany({
      select: {
        category: true,
        registrations: {
          where: { status: RegistrationStatus.REGISTERED },
          select: { id: true },
        },
        attendance: {
          where: { status: AttendanceStatus.PRESENT },
          select: { userId: true },
        },
      },
    }),
    prisma.feedback.groupBy({
      by: ["barrierCode"],
      where: { barrierCode: { not: null } },
      _count: { _all: true },
    }),
  ]);

  const distinctAttendees = attendeesByUser.length;
  const repeatAttendees = attendeesByUser.filter(
    (attendee) => attendee._count._all >= 2,
  ).length;

  const categoryTotals: Record<
    ActivityCategory,
    { confirmed: number; attended: number; attendeeIds: Set<string> }
  > = {
    [ActivityCategory.YOGA]: { confirmed: 0, attended: 0, attendeeIds: new Set() },
    [ActivityCategory.MOVE_30]: { confirmed: 0, attended: 0, attendeeIds: new Set() },
    [ActivityCategory.WALK]: { confirmed: 0, attended: 0, attendeeIds: new Set() },
    [ActivityCategory.SPORTS]: { confirmed: 0, attended: 0, attendeeIds: new Set() },
  };

  for (const session of sessionsByCategory) {
    categoryTotals[session.category].confirmed += session.registrations.length;
    categoryTotals[session.category].attended += session.attendance.length;
    for (const attendee of session.attendance) {
      categoryTotals[session.category].attendeeIds.add(attendee.userId);
    }
  }

  const barrierBreakdown: Array<{ barrierCode: BarrierCode; count: number }> = [];
  if (distinctAttendees >= PRIVACY_THRESHOLD) {
    let suppressedCount = 0;

    for (const barrier of barriers) {
      if (barrier.barrierCode === null) continue;

      if (barrier._count._all < PRIVACY_THRESHOLD) {
        suppressedCount += barrier._count._all;
      } else {
        barrierBreakdown.push({
          barrierCode: barrier.barrierCode,
          count: barrier._count._all,
        });
      }
    }

    if (suppressedCount > 0) {
      const other = barrierBreakdown.find(
        ({ barrierCode }) => barrierCode === BarrierCode.OTHER,
      );
      if (other) {
        other.count += suppressedCount;
      } else if (suppressedCount >= PRIVACY_THRESHOLD) {
        barrierBreakdown.push({
          barrierCode: BarrierCode.OTHER,
          count: suppressedCount,
        });
      }
    }
  }

  return NextResponse.json(
    {
      totalSessions,
      totalConfirmedRegistrations,
      totalAttended,
      registrationToAttendanceRate: percentage(
        totalAttended,
        totalConfirmedRegistrations,
      ),
      repeatParticipationRate:
        distinctAttendees < PRIVACY_THRESHOLD
          ? null
          : percentage(repeatAttendees, distinctAttendees),
      averageRating: feedbackAggregate._avg.rating,
      totalFeedbackCount: feedbackAggregate._count._all,
      attendanceByCategory: Object.entries(categoryTotals).map(
        ([category, totals]) => ({
          category,
          confirmed:
            totals.attendeeIds.size >= PRIVACY_THRESHOLD
              ? totals.confirmed
              : null,
          attended:
            totals.attendeeIds.size >= PRIVACY_THRESHOLD
              ? totals.attended
              : null,
          suppressed: totals.attendeeIds.size < PRIVACY_THRESHOLD,
        }),
      ),
      barrierBreakdown,
    },
    { headers: NO_STORE_HEADERS },
  );
}
