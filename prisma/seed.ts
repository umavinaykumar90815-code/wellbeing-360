import "dotenv/config";
import bcrypt from "bcryptjs";
import {
  ActivityCategory,
  RegistrationStatus,
  ResourceCategory,
  Role,
  TrainingTier,
} from "../app/generated/prisma/client";
import { prisma } from "../lib/prisma";

async function main() {
const PILOT_PASSWORD = "Pilot@2026";
const passwordHash = await bcrypt.hash(PILOT_PASSWORD, 12);

const operator = await prisma.user.upsert({
  where: { email: "operator@klu.edu.in" },
  update: {
    fullName: "Pilot Operator",
    passwordHash,
    role: Role.OPERATOR,
    pseudonymToken: null,
  },
  create: {
    email: "operator@klu.edu.in",
    fullName: "Pilot Operator",
    passwordHash,
    role: Role.OPERATOR,
  },
});

await prisma.user.upsert({
  where: { email: "reviewer@klu.edu.in" },
  update: {
    fullName: "Pilot Reviewer",
    passwordHash,
    role: Role.REVIEWER,
    pseudonymToken: null,
  },
  create: {
    email: "reviewer@klu.edu.in",
    fullName: "Pilot Reviewer",
    passwordHash,
    role: Role.REVIEWER,
  },
});

const demoStudent = await prisma.user.upsert({
  where: { email: "student@klu.edu.in" },
  update: {
    fullName: "Pilot Student",
    passwordHash,
    role: Role.STUDENT,
    pseudonymToken: "S-4821",
  },
  create: {
    email: "student@klu.edu.in",
    fullName: "Pilot Student",
    passwordHash,
    role: Role.STUDENT,
    pseudonymToken: "S-4821",
  },
});

const students = [demoStudent];

for (let index = 1; index <= 15; index += 1) {
  const suffix = String(index).padStart(2, "0");
  const student = await prisma.user.upsert({
    where: { email: `pilot.student${suffix}@klu.edu.in` },
    update: {
      fullName: `Pilot Student ${suffix}`,
      passwordHash,
      role: Role.STUDENT,
      pseudonymToken: `S-${4821 + index}`,
    },
    create: {
      email: `pilot.student${suffix}@klu.edu.in`,
      fullName: `Pilot Student ${suffix}`,
      passwordHash,
      role: Role.STUDENT,
      pseudonymToken: `S-${4821 + index}`,
    },
  });
  students.push(student);
}

const futureDate = (daysAhead: number, hourUtc: number): Date => {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + daysAhead);
  date.setUTCHours(hourUtc, 0, 0, 0);
  return date;
};

const sessionSeeds: Array<{
  slug: string;
  title: string;
  description: string;
  category: ActivityCategory;
  startsAt: Date;
  durationMinutes: number;
  capacity: number;
  location: string;
}> = [
  {
    slug: "morning-yoga",
    title: "Morning Yoga",
    description: "A gentle, non-clinical guided yoga session for general wellbeing.",
    category: ActivityCategory.YOGA,
    startsAt: futureDate(1, 3),
    durationMinutes: 45,
    capacity: 5,
    location: "Campus Wellness Studio",
  },
  {
    slug: "move-30-mobility",
    title: "Move 30: Mobility",
    description: "A moderate, adaptable movement session with seated options.",
    category: ActivityCategory.MOVE_30,
    startsAt: futureDate(2, 5),
    durationMinutes: 30,
    capacity: 20,
    location: "Indoor Activity Hall",
  },
  {
    slug: "campus-walk",
    title: "Campus Walk",
    description: "A relaxed group walk on an accessible campus route.",
    category: ActivityCategory.WALK,
    startsAt: futureDate(3, 4),
    durationMinutes: 30,
    capacity: 20,
    location: "Main Campus Gate",
  },
  {
    slug: "recreational-sports",
    title: "Recreational Badminton",
    description: "A beginner-friendly recreational sports session.",
    category: ActivityCategory.SPORTS,
    startsAt: futureDate(4, 5),
    durationMinutes: 45,
    capacity: 16,
    location: "Campus Sports Court",
  },
  {
    slug: "evening-yoga",
    title: "Evening Yoga",
    description: "A gentle mobility and relaxation session with modifications.",
    category: ActivityCategory.YOGA,
    startsAt: futureDate(5, 12),
    durationMinutes: 40,
    capacity: 18,
    location: "Campus Wellness Studio",
  },
];

const sessions = [];

for (const sessionSeed of sessionSeeds) {
  const session = await prisma.activitySession.upsert({
    where: { slug: sessionSeed.slug },
    update: {
      ...sessionSeed,
      createdById: operator.id,
    },
    create: {
      ...sessionSeed,
      createdById: operator.id,
    },
  });
  sessions.push(session);
}

const morningYoga = sessions[0];

if (!morningYoga) {
  throw new Error("Morning Yoga session was not seeded.");
}

for (
  const [index, student] of students
    .slice(0, morningYoga.capacity + 1)
    .entries()
) {
  const isWaitlisted = index >= morningYoga.capacity;
  await prisma.registration.upsert({
    where: {
      userId_activitySessionId: {
        userId: student.id,
        activitySessionId: morningYoga.id,
      },
    },
    update: {
      status: isWaitlisted
        ? RegistrationStatus.WAITLISTED
        : RegistrationStatus.CONFIRMED,
      waitlistPosition: isWaitlisted ? index - morningYoga.capacity + 1 : null,
    },
    create: {
      userId: student.id,
      activitySessionId: morningYoga.id,
      status: isWaitlisted
        ? RegistrationStatus.WAITLISTED
        : RegistrationStatus.CONFIRMED,
      waitlistPosition: isWaitlisted ? index - morningYoga.capacity + 1 : null,
    },
  });
}

const trainingSteps = [
  {
    tier: TrainingTier.BEGINNER,
    position: 1,
    title: "Joint-Loosening Warm-up",
    description:
      "Begin seated or standing with gentle, pain-free movement of the neck, shoulders, wrists, knees, and ankles. Keep the range comfortable.",
    durationMinutes: 5,
    isWarmup: true,
    isMandatory: true,
  },
  {
    tier: TrainingTier.BEGINNER,
    position: 2,
    title: "Mountain Pose (Tadasana)",
    description:
      "Stand with a comfortable base, soften the knees, and notice steady breathing. Use a wall or chair for support.",
    durationMinutes: 3,
    isWarmup: false,
    isMandatory: false,
  },
  {
    tier: TrainingTier.BEGINNER,
    position: 3,
    title: "Seated Side Stretch",
    description:
      "From a stable seated position, reach gently to each side without forcing the stretch or holding the breath.",
    durationMinutes: 4,
    isWarmup: false,
    isMandatory: false,
  },
  {
    tier: TrainingTier.BEGINNER,
    position: 4,
    title: "Calm Breathing and Cool-down",
    description:
      "Return to a comfortable position and allow breathing to settle naturally. Do not force or retain the breath.",
    durationMinutes: 3,
    isWarmup: false,
    isMandatory: false,
  },
  {
    tier: TrainingTier.INTERMEDIATE,
    position: 1,
    title: "Joint-Loosening Warm-up",
    description:
      "Complete gentle, pain-free movements for the major joints before progressing. Choose seated alternatives where helpful.",
    durationMinutes: 5,
    isWarmup: true,
    isMandatory: true,
  },
  {
    tier: TrainingTier.INTERMEDIATE,
    position: 2,
    title: "Supported Tree Pose (Vrikshasana)",
    description:
      "Practice a supported balance beside a wall or chair. Keep the raised foot low and gaze at a stable point.",
    durationMinutes: 4,
    isWarmup: false,
    isMandatory: false,
  },
  {
    tier: TrainingTier.INTERMEDIATE,
    position: 3,
    title: "Warrior II (Virabhadrasana II)",
    description:
      "Use a short, comfortable stance and keep the movement within a pain-free range. A chair can provide balance support.",
    durationMinutes: 4,
    isWarmup: false,
    isMandatory: false,
  },
  {
    tier: TrainingTier.INTERMEDIATE,
    position: 4,
    title: "Standing Cool-down",
    description:
      "Reduce effort gradually with relaxed shoulder and leg movements, then pause in a stable posture.",
    durationMinutes: 3,
    isWarmup: false,
    isMandatory: false,
  },
  {
    tier: TrainingTier.ADVANCED,
    position: 1,
    title: "Joint-Loosening Warm-up",
    description:
      "Start with a gradual, pain-free warm-up of the major joints and muscles. Do not skip this step before more dynamic movement.",
    durationMinutes: 6,
    isWarmup: true,
    isMandatory: true,
  },
  {
    tier: TrainingTier.ADVANCED,
    position: 2,
    title: "Adapted Sun Salutation",
    description:
      "Practice only a familiar, comfortable variation, moving slowly and using a chair or wall as needed. Skip any painful position.",
    durationMinutes: 6,
    isWarmup: false,
    isMandatory: false,
  },
  {
    tier: TrainingTier.ADVANCED,
    position: 3,
    title: "Extended Supported Balance",
    description:
      "Explore a supported balance only if comfortable, keeping the support within reach and avoiding unstable surfaces.",
    durationMinutes: 4,
    isWarmup: false,
    isMandatory: false,
  },
  {
    tier: TrainingTier.ADVANCED,
    position: 4,
    title: "Gradual Cool-down",
    description:
      "Finish with low-effort movements and relaxed breathing. Sit down if you feel unsteady.",
    durationMinutes: 4,
    isWarmup: false,
    isMandatory: false,
  },
];

const sourceNote =
  "Non-clinical educational adaptation informed by publicly available general guidance from India's Ministry of AYUSH, WHO, and ACSM; not an official protocol or endorsement.";
const safetyNote =
  "Stop if you feel pain, dizziness, or unusual discomfort. Choose a comfortable modification and consult a qualified professional if unsure whether activity is appropriate for you.";

for (const step of trainingSteps) {
  await prisma.trainingStep.upsert({
    where: {
      tier_position: {
        tier: step.tier,
        position: step.position,
      },
    },
    update: {
      ...step,
      sourceNote,
      safetyNote,
    },
    create: {
      ...step,
      sourceNote,
      safetyNote,
    },
  });
}

const resourceContacts = [
  {
    slug: "tele-manas",
    name: "Tele-MANAS",
    category: ResourceCategory.HELPLINE,
    phoneNumber: "14416",
    description:
      "India's national tele-mental health support service. For immediate danger, contact emergency services.",
    displayOrder: 1,
  },
  {
    slug: "emergency-112",
    name: "Emergency Services",
    category: ResourceCategory.EMERGENCY,
    phoneNumber: "112",
    description:
      "India's unified emergency number for urgent safety and emergency assistance.",
    displayOrder: 2,
  },
];

for (const contact of resourceContacts) {
  await prisma.resourceContact.upsert({
    where: { slug: contact.slug },
    update: contact,
    create: contact,
  });
}

console.info(
  `Seed complete: 3 demo accounts, 15 synthetic students, ${sessions.length} activity sessions, training steps, and ${resourceContacts.length} resource contacts.`,
);

}

main()
  .catch((error: unknown) => {
    console.error("Prisma seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
