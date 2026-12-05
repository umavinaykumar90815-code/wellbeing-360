import { Role, TrainingTier } from "@/app/generated/prisma/client";
import { AuthError, requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };
const TRAINING_TIERS = [
  TrainingTier.BEGINNER,
  TrainingTier.INTERMEDIATE,
  TrainingTier.ADVANCED,
];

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

function dateKeyInCampusTimeZone(value: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(value);
  const part = (type: string) =>
    parts.find((item) => item.type === type)?.value ?? "";

  return `${part("year")}-${part("month")}-${part("day")}`;
}

function previousDay(dateKey: string) {
  const date = new Date(`${dateKey}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

function getTrainingConsistency(completedAt: Date[]) {
  const activeDateKeys = Array.from(
    new Set(completedAt.map(dateKeyInCampusTimeZone)),
  ).sort((left, right) => right.localeCompare(left));
  const today = dateKeyInCampusTimeZone(new Date());
  let currentDayStreak = 0;

  const lastCompletionDate = activeDateKeys[0];
  if (lastCompletionDate) {
    const daysSinceLastCompletion =
      (Date.parse(`${today}T00:00:00.000Z`) -
        Date.parse(`${lastCompletionDate}T00:00:00.000Z`)) /
      86_400_000;

    if (daysSinceLastCompletion >= 0 && daysSinceLastCompletion <= 1) {
      let expectedDay = lastCompletionDate;
      for (const activeDate of activeDateKeys) {
        if (activeDate !== expectedDay) break;
        currentDayStreak += 1;
        expectedDay = previousDay(expectedDay);
      }
    }
  }

  return {
    totalSessionsCompleted: completedAt.length,
    activeDays: activeDateKeys.length,
    currentDayStreak,
  };
}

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

  const [steps, groupedCompletions, completionRecords] = await Promise.all([
    prisma.trainingStep.findMany({
      orderBy: [{ tier: "asc" }, { position: "asc" }],
    }),
    prisma.trainingCompletion.groupBy({
      by: ["tier"],
      where: { userId: user.id },
      _count: { _all: true },
    }),
    prisma.trainingCompletion.findMany({
      where: { userId: user.id },
      select: { completedAt: true },
      orderBy: { completedAt: "desc" },
    }),
  ]);

  const completionCounts = emptyCounts();
  for (const completion of groupedCompletions) {
    completionCounts[completion.tier] = completion._count._all;
  }

  const stepsByTier = Object.fromEntries(
    TRAINING_TIERS.map((tier) => [
      tier,
      steps
        .filter((step) => step.tier === tier)
        .sort((left, right) => left.position - right.position),
    ]),
  );

  return NextResponse.json(
    {
      programTitle: "Guided Yoga & Mobility Protocol (AYUSH / WHO Standards)",
      stepsByTier,
      completionCounts,
      unlockedTiers: getUnlockedTiers(completionCounts),
      consistency: getTrainingConsistency(
        completionRecords.map(({ completedAt }) => completedAt),
      ),
    },
    { headers: NO_STORE_HEADERS },
  );
}
