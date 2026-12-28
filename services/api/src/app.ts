import Fastify, { type FastifyInstance } from "fastify";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import { env } from "./config/env.js";
import { checkDatabase } from "./db/client.js";

export interface AppOptions { databaseCheck?: () => Promise<void>; }

export async function buildApp(options: AppOptions = {}): Promise<FastifyInstance> {
  const app = Fastify({
    logger: { level: env.LOG_LEVEL, redact: ["req.headers.authorization", "req.headers.cookie"] },
    trustProxy: false,
    bodyLimit: 1_048_576
  });
  await app.register(helmet);
  await app.register(rateLimit, { max: 120, timeWindow: "1 minute" });

  app.get("/health/live", async () => ({ status: "ok", service: "tms-next-api" }));
  app.get("/health/ready", async (_request, reply) => {
    try {
      await (options.databaseCheck ?? checkDatabase)();
      return { status: "ready", dependencies: { database: "available" } };
    } catch {
      return reply.code(503).send({ status: "not_ready", dependencies: { database: "unavailable" } });
    }
  });
  app.get("/v1/meta", async () => ({ name: "TMS NEXT API", version: "0.1.0", apiVersion: "v1" }));
  return app;
}
