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

  await prisma.feedback.create({
    data: {
      activitySessionId: activitySession.id,
      rating: parsed.data.rating,
      barrierCode: parsed.data.barrierCode ?? null,
    },
  });

  return NextResponse.json({ ok: true }, { status: 201, headers: NO_STORE_HEADERS });
}
