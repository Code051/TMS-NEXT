import { z } from "zod";

export const emailSchema = z.string().trim().email().max(254).transform((value) => value.toLowerCase());
export const passwordSchema = z.string().min(12, "Password must contain at least 12 characters").max(128);

export const registerSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  displayName: z.string().trim().min(2).max(120)
}).strict();

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128)
}).strict();

export const refreshSessionSchema = z.object({
  refreshToken: z.string().min(32).max(512)
}).strict();

export const userProfileSchema = z.object({
  id: z.string().uuid(),
  email: emailSchema,
  displayName: z.string().trim().min(2).max(120),
  role: z.enum(["user", "admin", "super_admin"]).optional(),
  createdAt: z.string().datetime()
});

export const apiErrorSchema = z.object({
  error: z.object({
    code: z.string().min(1),
    message: z.string().min(1),
    requestId: z.string().optional()
  })
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type RefreshSessionInput = z.infer<typeof refreshSessionSchema>;
export type UserProfile = z.infer<typeof userProfileSchema>;
export type ApiError = z.infer<typeof apiErrorSchema>;
