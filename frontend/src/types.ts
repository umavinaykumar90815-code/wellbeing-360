export type UserRole = "STUDENT" | "OPERATOR" | "REVIEWER" | "ADMIN";
export type ActivityCategory = "YOGA" | "MOVE_30" | "WALK" | "SPORTS";
export type RegistrationStatus = "CONFIRMED" | "WAITLISTED" | "CANCELLED";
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

export interface AuthUser {
  id: string;
  email: string;
  role: UserRole;
  pseudonymToken: string | null;
}
