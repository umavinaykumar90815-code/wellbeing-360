import { requireAdminRequest } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const authorization = await requireAdminRequest();
  if (!authorization.ok) return authorization.response;

  const { id } = await params;
  const user = await prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      fullName: true,
      email: true,
      role: true,
      pseudonymToken: true,
      active: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  if (!user) {
    return NextResponse.json(
      { error: "User not found." },
      { status: 404, headers: NO_STORE_HEADERS },
    );
  }

  const activitySessionSelect = {
    id: true,
    slug: true,
    title: true,
    description: true,
    category: true,
    startsAt: true,
    durationMinutes: true,
    capacity: true,
    location: true,
    createdById: true,
    createdAt: true,
    updatedAt: true,
  } as const;

  const [
    registrations,
    checkIns,
    checkInsMarked,
    trainingCompletions,
    sessionsCreated,
    auditLogs,
  ] = await Promise.all([
    prisma.registration.findMany({
      where: { userId: id },
      orderBy: { registeredAt: "desc" },
      select: {
        id: true,
        status: true,
        waitlistPosition: true,
        registeredAt: true,
        updatedAt: true,
        activitySession: { select: activitySessionSelect },
      },
    }),
    prisma.attendanceRecord.findMany({
      where: { userId: id },
      orderBy: { markedAt: "desc" },
      select: {
        id: true,
        status: true,
        markedAt: true,
        markedById: true,
        user: { select: { id: true, fullName: true, email: true } },
        markedBy: {
          select: { id: true, fullName: true, email: true },
        },
        activitySession: { select: activitySessionSelect },
      },
    }),
    prisma.attendanceRecord.findMany({
      where: { markedById: id },
      orderBy: { markedAt: "desc" },
      select: {
        id: true,
        status: true,
        markedAt: true,
        markedById: true,
        user: { select: { id: true, fullName: true, email: true } },
        markedBy: {
          select: { id: true, fullName: true, email: true },
        },
        activitySession: { select: activitySessionSelect },
      },
    }),
    prisma.trainingCompletion.findMany({
      where: { userId: id },
      orderBy: { completedAt: "desc" },
      select: {
        id: true,
        tier: true,
        completedAt: true,
        durationMinutes: true,
      },
    }),
    prisma.activitySession.findMany({
      where: { createdById: id },
      orderBy: { startsAt: "desc" },
      select: activitySessionSelect,
    }),
    prisma.adminAuditLog.findMany({
      where: {
        OR: [{ adminEmail: user.email }, { targetEmail: user.email }],
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        adminEmail: true,
        action: true,
        targetEmail: true,
        targetRole: true,
        details: true,
        createdAt: true,
      },
    }),
  ]);

  const auditLogsPerformed = auditLogs.filter(
    (log) => log.adminEmail === user.email,
  ).length;
  const auditLogsTargeted = auditLogs.filter(
    (log) => log.targetEmail === user.email,
  ).length;

  return NextResponse.json(
    {
      user: {
        ...user,
        pseudonymId: user.pseudonymToken,
      },
      activity: {
        registrations,
        checkIns,
        checkInsMarked,
        trainingCompletions,
        sessionsCreated,
        auditLogs: auditLogs.map((log) => ({
          ...log,
          performedByUser: log.adminEmail === user.email,
          targetedUser: log.targetEmail === user.email,
        })),
      },
      summary: {
        registrationCount: registrations.length,
        checkInCount: checkIns.length,
        checkInsMarkedCount: checkInsMarked.length,
        checkInsPresentCount: checkIns.filter(
          (record) => record.status === "PRESENT",
        ).length,
        checkInsAbsentCount: checkIns.filter(
          (record) => record.status === "ABSENT",
        ).length,
        trainingCompletionCount: trainingCompletions.length,
        sessionsCreatedCount: sessionsCreated.length,
        auditLogCount: auditLogs.length,
        auditLogsPerformedCount: auditLogsPerformed,
        auditLogsTargetedCount: auditLogsTargeted,
      },
    },
    { headers: NO_STORE_HEADERS },
  );
}
