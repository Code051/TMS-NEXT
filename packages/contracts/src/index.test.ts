import { describe, expect, it } from "vitest";
import { requestOtpSchema, verifyOtpSchema } from "./index.js";

describe("shared authentication contracts", () => {
  it("accepts Iranian phone numbers in E.164 format", () => {
    expect(requestOtpSchema.safeParse({ phone: "+989121234567" }).success).toBe(true);
  });

  it("rejects local phone formats and unknown fields", () => {
    expect(requestOtpSchema.safeParse({ phone: "09121234567" }).success).toBe(false);
    expect(requestOtpSchema.safeParse({ phone: "+989121234567", admin: true }).success).toBe(false);
  });

  it("requires a UUID challenge and six-digit OTP", () => {
    const base = { phone: "+989121234567", challengeId: "2f6d2f3a-3e5a-4a1f-9f1e-123456789abc", code: "123456", device: { name: "Android", platform: "android" } };
    expect(verifyOtpSchema.safeParse(base).success).toBe(true);
    expect(verifyOtpSchema.safeParse({ ...base, code: "1234" }).success).toBe(false);
    expect(verifyOtpSchema.safeParse({ ...base, challengeId: "not-a-uuid" }).success).toBe(false);
  });
});
