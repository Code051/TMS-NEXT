import { describe, expect, it } from "vitest";
import { emailSchema, loginSchema, passwordSchema, registerSchema, refreshSessionSchema, userProfileSchema } from "./index.js";

describe("email and password contracts", () => {
  it("normalizes email addresses", () => {
    expect(emailSchema.parse("  USER@Example.COM ")).toBe("user@example.com");
  });
  it("rejects malformed email addresses", () => {
    expect(emailSchema.safeParse("not-an-email").success).toBe(false);
  });
  it("requires strong registration passwords", () => {
    expect(passwordSchema.safeParse("short").success).toBe(false);
    expect(registerSchema.safeParse({ email: "a@example.com", password: "A-very-strong-passphrase", displayName: "Ali" }).success).toBe(true);
  });
  it("validates login credentials", () => {
    expect(loginSchema.safeParse({ email: "a@example.com", password: "x" }).success).toBe(true);
    expect(loginSchema.safeParse({ email: "a@example.com", password: "" }).success).toBe(false);
  });
  it("requires an opaque refresh token", () => {
    expect(refreshSessionSchema.safeParse({ refreshToken: "x".repeat(48) }).success).toBe(true);
  });
});

describe("user profile contract", () => {
  it("accepts known authorization roles", () => {
    expect(userProfileSchema.safeParse({
      id: "00000000-0000-4000-8000-000000000001",
      email: "admin@example.com",
      displayName: "Admin",
      role: "super_admin",
      createdAt: "2026-12-28T00:00:00.000Z"
    }).success).toBe(true);
  });
});
