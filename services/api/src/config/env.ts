import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  API_HOST: z.string().default("127.0.0.1"),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(8080),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required").default("postgres://tms_next:tms_next@127.0.0.1:5432/tms_next"),
  AUTH_TOKEN_SECRET: z.string().min(32).default("development-only-change-this-secret-before-deploy"),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info")
}).superRefine((value, ctx) => {
  if (value.NODE_ENV === "production" && !process.env.DATABASE_URL) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["DATABASE_URL"], message: "DATABASE_URL must be configured in production" });
  }
  if (value.NODE_ENV === "production" && (!process.env.AUTH_TOKEN_SECRET || process.env.AUTH_TOKEN_SECRET.length < 32)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["AUTH_TOKEN_SECRET"], message: "A unique AUTH_TOKEN_SECRET of at least 32 characters is required in production" });
  }
});

export const env = envSchema.parse(process.env);
