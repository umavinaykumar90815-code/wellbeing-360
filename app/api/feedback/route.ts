import { Role } from "@/app/generated/prisma/client";
import { AuthError, requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { feedbackSchema } from "@/lib/validators";
import { NextResponse } from "next/server";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  try {
    await requireRole([Role.STUDENT]);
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

  const parsed = feedbackSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid feedback.", details: parsed.error.issues },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  if (parsed.data.sessionId) {
    const activitySession = await prisma.activitySession.findUnique({
      where: { id: parsed.data.sessionId },
      select: { id: true },
    });

    if (!activitySession) {
      return NextResponse.json(
        { error: "Activity session not found." },
        { status: 404, headers: NO_STORE_HEADERS },
      );
    }
  }

  await prisma.feedback.create({
    data: {
      activitySessionId: parsed.data.sessionId,
      rating: parsed.data.rating,
      barrierCode: parsed.data.barrierCode ?? null,
      focusTags: parsed.data.focusTags,
      comments: parsed.data.comments ?? null,
    },
  });

  return NextResponse.json({ ok: true }, { status: 201, headers: NO_STORE_HEADERS });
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

  const feedback = await prisma.feedback.findMany({
    orderBy: { submittedAt: "desc" },
    take: 100,
    select: {
      id: true,
      rating: true,
      focusTags: true,
      comments: true,
      submittedAt: true,
      activitySession: { select: { title: true } },
    },
  });

  return NextResponse.json(
    feedback.map(({ activitySession, ...item }) => ({
      ...item,
      sessionTitle: activitySession?.title ?? "General platform experience",
    })),
    { headers: NO_STORE_HEADERS },
  );
}
