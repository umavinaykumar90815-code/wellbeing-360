import { Prisma, RegistrationStatus } from "@/app/generated/prisma/client";
import { prisma } from "@/lib/prisma";

type RegistrationTarget =
  | { sessionId: string }
  | { registrationId: string };

async function cancelInTransaction(
  transaction: Prisma.TransactionClient,
  userId: string,
  target: RegistrationTarget,
) {
  const registration = await transaction.registration.findFirst({
    where: {
      userId,
      ...("sessionId" in target
        ? { activitySessionId: target.sessionId }
        : { id: target.registrationId }),
    },
    select: {
      id: true,
      activitySessionId: true,
      status: true,
      waitlistPosition: true,
    },
  });

  if (!registration || registration.status === RegistrationStatus.CANCELLED) {
    return false;
  }

  await transaction.registration.update({
    where: { id: registration.id },
    data: {
      status: RegistrationStatus.CANCELLED,
      waitlistPosition: null,
    },
  });

  if (registration.status === RegistrationStatus.REGISTERED) {
    const nextInQueue = await transaction.registration.findFirst({
      where: {
        activitySessionId: registration.activitySessionId,
        status: RegistrationStatus.WAITLISTED,
      },
      orderBy: { waitlistPosition: "asc" },
      select: { id: true, waitlistPosition: true },
    });

    if (nextInQueue) {
      await transaction.registration.update({
        where: { id: nextInQueue.id },
        data: {
          status: RegistrationStatus.REGISTERED,
          waitlistPosition: null,
        },
      });

      const remaining = await transaction.registration.findMany({
        where: {
          activitySessionId: registration.activitySessionId,
          status: RegistrationStatus.WAITLISTED,
          waitlistPosition: { gt: nextInQueue.waitlistPosition ?? 0 },
        },
        orderBy: { waitlistPosition: "asc" },
        select: { id: true, waitlistPosition: true },
      });

      for (const queued of remaining) {
        await transaction.registration.update({
          where: { id: queued.id },
          data: { waitlistPosition: (queued.waitlistPosition ?? 1) - 1 },
        });
      }
    }
  } else if (registration.waitlistPosition !== null) {
    const remaining = await transaction.registration.findMany({
      where: {
        activitySessionId: registration.activitySessionId,
        status: RegistrationStatus.WAITLISTED,
        waitlistPosition: { gt: registration.waitlistPosition },
      },
      orderBy: { waitlistPosition: "asc" },
      select: { id: true, waitlistPosition: true },
    });

    for (const queued of remaining) {
      await transaction.registration.update({
        where: { id: queued.id },
        data: { waitlistPosition: (queued.waitlistPosition ?? 1) - 1 },
      });
    }
  }

  return true;
}

export async function cancelRegistration(
  userId: string,
  target: RegistrationTarget,
) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await prisma.$transaction(
        (transaction) => cancelInTransaction(transaction, userId, target),
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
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

  throw new Error("Unable to complete registration cancellation.");
}
