import type {
  ActivityCategory,
  BarrierCode,
  FeedbackFocusTag,
  Role,
} from "@/app/generated/prisma/client";

export const SESSION_COOKIE_NAME = "wellbeing360_session";
export const SESSION_DURATION_SECONDS = 7 * 24 * 60 * 60;
export const SESSIONS_TO_UNLOCK = 8;

export const ROLE_LABELS: Record<Role, string> = {
  STUDENT: "Student",
  OPERATOR: "Operator",
  REVIEWER: "Reviewer",
  ADMIN: "Administrator",
};

export const ACTIVITY_CATEGORY_LABELS: Record<ActivityCategory, string> = {
  YOGA: "Yoga",
  MOVE_30: "Move 30",
  WALK: "Walk Club",
  SPORTS: "Sports",
};

export const ACCESS_BARRIER_LABELS: Record<BarrierCode, string> = {
  TIME: "Time",
  LOCATION: "Location",
  COST: "Cost",
  ACCESSIBILITY: "Accessibility",
  SCHEDULING: "Scheduling",
  FACILITIES: "Facilities",
  OTHER: "Other",
};

export const FEEDBACK_FOCUS_TAG_LABELS: Record<FeedbackFocusTag, string> = {
  ACCESSIBILITY: "Accessibility",
  TIMING: "Timing",
  LOCATION: "Location",
  FACILITATOR: "Facilitator",
  CONTENT: "Content",
  COMMUNICATION: "Communication",
  OTHER: "Other",
};

export const SAFETY_DISCLAIMER =
  "This is general wellbeing information, not medical advice. Stop immediately if you feel pain, dizziness, or unusual discomfort.";

export const PHYSICAL_SAFETY_DISCLAIMER = SAFETY_DISCLAIMER;

export const SUPPORT_CONTACTS = [
  { name: "Tele-MANAS", phoneNumber: "14416" },
  { name: "Emergency Services", phoneNumber: "112" },
] as const;
