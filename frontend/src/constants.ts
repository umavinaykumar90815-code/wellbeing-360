import type {
  ActivityCategory,
  BarrierCode,
  FeedbackFocusTag,
  ResourceTopic,
  ResourceCategory,
  UserRole,
} from "@/types";

export const SESSION_TOKEN_KEY = "wellbeing360_token";
export const SESSIONS_TO_UNLOCK = 8;

export const ROLE_LABELS: Record<UserRole, string> = {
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

export const RESOURCE_TOPIC_LABELS: Record<ResourceTopic, string> = {
  ERGONOMICS: "Desk ergonomics",
  EYE_STRAIN: "Eye strain",
  BREATHING: "Breathing",
  SLEEP: "Sleep",
  MOVEMENT: "Movement",
  NUTRITION: "Nutrition",
  TIME_MANAGEMENT: "Time management",
  PEER_SUPPORT: "Peer support",
};

export const RESOURCE_CATEGORY_LABELS: Record<ResourceCategory, string> = {
  HELPLINE: "Helpline",
  EMERGENCY: "Emergency",
  CAMPUS_SUPPORT: "Campus support",
};

export const PHYSICAL_SAFETY_DISCLAIMER =
  "This is general wellbeing information, not medical advice. Stop immediately if you feel pain, dizziness, or unusual discomfort.";
