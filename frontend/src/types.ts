export type UserRole = "STUDENT" | "OPERATOR" | "REVIEWER" | "ADMIN";
export type ActivityCategory = "YOGA" | "MOVE_30" | "WALK" | "SPORTS";
export type RegistrationStatus = "REGISTERED" | "WAITLISTED" | "CANCELLED";
export type FeedbackFocusTag =
  | "ACCESSIBILITY"
  | "TIMING"
  | "LOCATION"
  | "FACILITATOR"
  | "CONTENT"
  | "COMMUNICATION"
  | "OTHER";
export type TrainingTier = "BEGINNER" | "INTERMEDIATE" | "ADVANCED";
export type BarrierCode =
  | "TIME"
  | "LOCATION"
  | "COST"
  | "ACCESSIBILITY"
  | "SCHEDULING"
  | "FACILITIES"
  | "OTHER";
export type ResourceCategory = "HELPLINE" | "EMERGENCY" | "CAMPUS_SUPPORT";
export type ResourceType = "EDUCATIONAL" | "CONTACT";
export type ResourceTopic =
  | "ERGONOMICS"
  | "EYE_STRAIN"
  | "BREATHING"
  | "SLEEP"
  | "MOVEMENT"
  | "NUTRITION"
  | "TIME_MANAGEMENT"
  | "PEER_SUPPORT";

export interface AuthUser {
  id: string;
  email: string;
  role: UserRole;
  pseudonymToken: string | null;
}
