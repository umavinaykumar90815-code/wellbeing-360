import {
  ActivityCategory,
  BarrierCode,
  FeedbackFocusTag,
  TrainingTier,
} from "@/app/generated/prisma/client";
import { z } from "zod";

export const loginSchema = z
  .object({
    email: z.string().trim().toLowerCase().email().max(254),
    password: z
      .string()
      .min(1)
      .refine((value) => new TextEncoder().encode(value).byteLength <= 72, {
        message: "Password must not exceed 72 UTF-8 bytes.",
      }),
  })
  .strict();

export const registerSchema = z
  .object({
    fullName: z.string().trim().min(1, "Enter your full name.").max(120),
    email: z.string().trim().toLowerCase().email().max(254),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters.")
      .refine((value) => new TextEncoder().encode(value).byteLength <= 72, {
        message: "Password must not exceed 72 UTF-8 bytes.",
      }),
  })
  .strict();

export const forgotPasswordSchema = z
  .object({
    email: z.string().trim().toLowerCase().email().max(254),
  })
  .strict();

export const resetPasswordSchema = z
  .object({
    email: z.string().trim().toLowerCase().email().max(254),
    resetToken: z.string().min(1),
    newPassword: z
      .string()
      .min(8, "Password must be at least 8 characters.")
      .refine((value) => new TextEncoder().encode(value).byteLength <= 72, {
        message: "Password must not exceed 72 UTF-8 bytes.",
      }),
  })
  .strict();

export const adminProvisionSchema = z
  .object({
    fullName: z.string().trim().min(1, "Enter a full name.").max(120),
    email: z.string().trim().toLowerCase().email().max(254),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters.")
      .refine((value) => new TextEncoder().encode(value).byteLength <= 72, {
        message: "Password must not exceed 72 UTF-8 bytes.",
      }),
    role: z.enum(["OPERATOR", "REVIEWER"]),
  })
  .strict();

export const accountStatusSchema = z
  .object({ active: z.boolean() })
  .strict();

export const adminPasswordResetSchema = z
  .object({
    newPassword: z
      .string()
      .min(8, "Password must be at least 8 characters.")
      .refine((value) => new TextEncoder().encode(value).byteLength <= 72, {
        message: "Password must not exceed 72 UTF-8 bytes.",
      }),
  })
  .strict();

export const createSessionSchema = z
  .object({
    title: z.string().trim().min(1).max(120),
    category: z.nativeEnum(ActivityCategory),
    description: z.string().trim().min(1).max(2000),
    venue: z.string().trim().min(1).max(200),
    capacity: z.number().int().min(1).max(200),
    sessionDate: z.iso.date(),
    startTime: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
    durationMins: z.number().int().min(1).max(1440),
  })
  .strict();

export const registrationActionSchema = z
  .object({
    sessionId: z.string().trim().min(1),
  })
  .strict();

export const bulkAttendanceSchema = z
  .object({
    sessionId: z.string().trim().min(1),
    records: z
      .array(
        z
          .object({
            registrationId: z.string().trim().min(1),
            attended: z.boolean(),
          })
          .strict(),
      )
      .min(1),
  })
  .strict()
  .refine(
    ({ records }) =>
      new Set(records.map(({ registrationId }) => registrationId)).size ===
      records.length,
    { path: ["records"], message: "Registration IDs must be unique." },
  );

export const verifyCheckInSchema = z
  .object({
    sessionId: z.string().trim().min(1).max(128),
    pseudonymToken: z.string().trim().min(1).max(64),
    pin: z.string().trim().regex(/^\d{3}$/),
  })
  .strict();

export const trainingCompleteSchema = z
  .object({
    tier: z.nativeEnum(TrainingTier),
  })
  .strict();

export const feedbackSchema = z
  .object({
    sessionId: z.string().trim().min(1).nullable(),
    rating: z.number().int().min(1).max(5),
    barrierCode: z.nativeEnum(BarrierCode).nullable().optional(),
    focusTags: z.array(z.nativeEnum(FeedbackFocusTag)).max(7).default([]),
    comments: z.string().trim().max(2000).nullable().optional(),
  })
  .strict();

export type LoginInput = z.infer<typeof loginSchema>;
export type CreateSessionInput = z.infer<typeof createSessionSchema>;
export type RegistrationActionInput = z.infer<typeof registrationActionSchema>;
export type BulkAttendanceInput = z.infer<typeof bulkAttendanceSchema>;
export type VerifyCheckInInput = z.infer<typeof verifyCheckInSchema>;
export type TrainingCompleteInput = z.infer<typeof trainingCompleteSchema>;
export type FeedbackInput = z.infer<typeof feedbackSchema>;
