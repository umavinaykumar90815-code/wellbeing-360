import { Role, TrainingTier } from "@/app/generated/prisma/client";
import { AuthError, requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { trainingCompleteSchema } from "@/lib/validators";
import { NextResponse } from "next/server";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

type CompletionCounts = Record<TrainingTier, number>;

const emptyCounts = (): CompletionCounts => ({
  [TrainingTier.BEGINNER]: 0,
  [TrainingTier.INTERMEDIATE]: 0,
  [TrainingTier.ADVANCED]: 0,
});

function getUnlockedTiers(counts: CompletionCounts) {
  return {
    [TrainingTier.BEGINNER]: true,
    [TrainingTier.INTERMEDIATE]:
      counts[TrainingTier.BEGINNER] >= 8,
    [TrainingTier.ADVANCED]:
      counts[TrainingTier.INTERMEDIATE] >= 8,
  };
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON." },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const parsed = trainingCompleteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid training tier.", details: parsed.error.issues },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const result = await prisma.$transaction(async (transaction) => {
    const [groupedCompletions, durationAggregate] = await Promise.all([
      transaction.trainingCompletion.groupBy({
        by: ["tier"],
        where: { userId: user.id },
        _count: { _all: true },
      }),
      transaction.trainingStep.aggregate({
        where: { tier: parsed.data.tier },
        _sum: { durationMinutes: true },
        _count: { _all: true },
      }),
    ]);

    const completionCounts = emptyCounts();
    for (const completion of groupedCompletions) {
      completionCounts[completion.tier] = completion._count._all;
    }

    const unlockedTiers = getUnlockedTiers(completionCounts);
    if (!unlockedTiers[parsed.data.tier]) {
      return { kind: "locked" as const };
    }

    const durationMinutes = durationAggregate._sum.durationMinutes;
    if (durationAggregate._count._all === 0 || durationMinutes === null) {
      return { kind: "not_configured" as const };
    }

    await transaction.trainingCompletion.create({
      data: {
        userId: user.id,
        tier: parsed.data.tier,
        durationMinutes,
      },
    });

    completionCounts[parsed.data.tier] += 1;

    return {
      kind: "completed" as const,
      completionCounts,
      unlockedTiers: getUnlockedTiers(completionCounts),
    };
  });

  if (result.kind === "locked") {
    return NextResponse.json(
      { error: "This training tier is still locked." },
      { status: 403, headers: NO_STORE_HEADERS },
    );
  }

  if (result.kind === "not_configured") {
    return NextResponse.json(
      { error: "No training steps are configured for this tier." },
      { status: 409, headers: NO_STORE_HEADERS },
    );
  }

  return NextResponse.json(
    {
      ok: true,
      completionCounts: result.completionCounts,
      unlockedTiers: result.unlockedTiers,
    },
    { headers: NO_STORE_HEADERS },
  );
}
