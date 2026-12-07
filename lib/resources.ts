const education = [
  {
    id: "desk-posture",
    name: "Desk posture ergonomics",
    category: "ERGONOMICS",
    description:
      "A practical, non-clinical guide to arranging a comfortable study space.",
    steps: [
      "Keep your screen near eye level and about an arm's length away.",
      "Rest your feet on the floor or a stable support.",
      "Let shoulders relax and keep frequently used items within easy reach.",
    ],
  },
  {
    id: "20-20-20",
    name: "20-20-20 eye-strain reset",
    category: "EYE_STRAIN",
    description:
      "A short reminder to take regular visual breaks during screen study.",
    steps: [
      "About every 20 minutes, look at something roughly 20 feet away.",
      "Keep looking for at least 20 seconds and blink naturally.",
      "Adjust screen brightness and text size for a comfortable view.",
    ],
  },
  {
    id: "box-breathing",
    name: "Box breathing for exam focus",
    category: "BREATHING",
    description:
      "An optional, gentle paced-breathing exercise for a brief study pause.",
    steps: [
      "Sit comfortably and let your breathing stay easy.",
      "If comfortable, breathe in, pause, breathe out, and pause for a count of four each.",
      "Repeat for a few rounds; return to normal breathing or stop if uncomfortable.",
    ],
  },
  {
    id: "sleep-hygiene",
    name: "Sleep hygiene checklist",
    category: "SLEEP",
    description:
      "Simple routines that can make it easier to wind down before rest.",
    steps: [
      "Keep a regular wind-down routine when your schedule allows.",
      "Make the sleep space comfortable, dim, and as quiet as practical.",
      "Set aside tomorrow's study list before settling down.",
    ],
  },
  {
    id: "hydration-stretch",
    name: "Hydration & stretch breaks",
    category: "MOVEMENT",
    description:
      "Gentle reminders to pause, drink water, and move during long study blocks.",
    steps: [
      "Keep water nearby and sip to thirst.",
      "Stand, walk, or choose a comfortable seated stretch between study blocks.",
      "Move within a pain-free range and stop if anything feels uncomfortable.",
    ],
  },
  {
    id: "hostel-meals",
    name: "Balanced hostel meal tips",
    category: "NUTRITION",
    description:
      "General ideas for building satisfying meals from available campus options.",
    steps: [
      "When available, combine a grain or staple with a protein-rich food.",
      "Add a fruit or vegetable when convenient and drink water with meals.",
      "Choose portions and foods that fit your preferences, access, and budget.",
    ],
  },
  {
    id: "time-blocking",
    name: "Academic time-blocking",
    category: "TIME_MANAGEMENT",
    description:
      "A flexible way to plan study tasks and breaks around your real schedule.",
    steps: [
      "Pick one specific task and estimate a manageable first block.",
      "Schedule short breaks and leave buffer time between commitments.",
      "Review the plan at the end of the day and adjust without self-judgment.",
    ],
  },
  {
    id: "peer-checkins",
    name: "Peer support check-ins",
    category: "PEER_SUPPORT",
    description:
      "Ideas for supportive, respectful conversations with a trusted peer.",
    steps: [
      "Ask whether now is a good time to talk and listen without rushing to fix.",
      "Share only what feels comfortable and respect each other's boundaries.",
      "For urgent or professional support, contact the campus or national help contacts below.",
    ],
  },
] as const;

const contacts = [
  {
    id: "klu-counseling-wellness",
    name: "KL University Student Counseling & Wellness Center",
    category: "CAMPUS_SUPPORT",
    phoneNumber: "",
    description: "Student Activity Center / Counseling Block, Vaddeswaram Campus.",
    url: null,
    displayOrder: 1,
  },
  {
    id: "klu-campus-health",
    name: "KLU Campus Health Center & Medical Dispensary",
    category: "CAMPUS_SUPPORT",
    phoneNumber: "",
    description: "24/7 Campus Medical Unit, Vaddeswaram.",
    url: null,
    displayOrder: 2,
  },
  {
    id: "klu-sac-wellbeing",
    name: "KLU SAC Health & Well-being Cell",
    category: "CAMPUS_SUPPORT",
    phoneNumber: "",
    description: "Peer Wellness & Safe Life Desk.",
    url: null,
    displayOrder: 3,
  },
  {
    id: "tele-manas",
    name: "Tele-MANAS (Govt. of India 24/7 Mental Health Helpline)",
    category: "HELPLINE",
    phoneNumber: "14416 / 1800-891-4416",
    description: "Government of India 24/7 mental health helpline.",
    url: null,
    displayOrder: 4,
  },
] as const;

export const WELLBEING_RESOURCES = [
  ...education.map((item, index) => ({
    ...item,
    resourceType: "EDUCATIONAL" as const,
    nonClinical: true as const,
    phoneNumber: "",
    url: null,
    displayOrder: index,
  })),
  ...contacts.map((item) => ({
    ...item,
    resourceType: "CONTACT" as const,
  })),
];

export const RESOURCE_CATEGORIES = [
  "ERGONOMICS",
  "EYE_STRAIN",
  "BREATHING",
  "SLEEP",
  "MOVEMENT",
  "NUTRITION",
  "TIME_MANAGEMENT",
  "PEER_SUPPORT",
] as const;

export const WELLBEING_RESOURCE_CATEGORY_LABELS: Record<
  (typeof RESOURCE_CATEGORIES)[number],
  string
> = {
  ERGONOMICS: "Desk ergonomics",
  EYE_STRAIN: "Eye strain",
  BREATHING: "Breathing",
  SLEEP: "Sleep",
  MOVEMENT: "Movement",
  NUTRITION: "Nutrition",
  TIME_MANAGEMENT: "Time management",
  PEER_SUPPORT: "Peer support",
};
