import { describe, expect, it } from "vitest";
import { emailSchema, loginSchema, passwordSchema, registerSchema, refreshSessionSchema } from "./index.js";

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
