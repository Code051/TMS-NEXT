import { z } from "zod";

export const phoneE164Schema = z.string().regex(/^\+[1-9]\d{7,14}$/, "Phone number must use E.164 format");

export const requestOtpSchema = z.object({
  phone: phoneE164Schema,
  purpose: z.enum(["login", "register"]).default("login")
}).strict();

export const verifyOtpSchema = z.object({
  phone: phoneE164Schema,
  challengeId: z.string().uuid(),
  code: z.string().regex(/^\d{6}$/, "OTP must contain exactly 6 digits"),
  device: z.object({
    name: z.string().trim().min(1).max(120),
    platform: z.enum(["android", "windows"]),
    publicKey: z.string().min(32).max(4096).optional()
  }).strict()
}).strict();

export const userProfileSchema = z.object({
  id: z.string().uuid(),
  phone: phoneE164Schema,
  displayName: z.string().trim().min(1).max(120).nullable(),
  createdAt: z.string().datetime()
});

export const apiErrorSchema = z.object({
  error: z.object({
    code: z.string().min(1),
    message: z.string().min(1),
    requestId: z.string().optional()
  })
});

export type RequestOtpInput = z.infer<typeof requestOtpSchema>;
export type VerifyOtpInput = z.infer<typeof verifyOtpSchema>;
export type UserProfile = z.infer<typeof userProfileSchema>;
export type ApiError = z.infer<typeof apiErrorSchema>;
