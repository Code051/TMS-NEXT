import { afterEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "./app.js";

describe("TMS NEXT API", () => {
  let app: FastifyInstance | undefined;
  afterEach(async () => { await app?.close(); app = undefined; });

  it("reports liveness without requiring database access", async () => {
    app = await buildApp({ databaseCheck: async () => { throw new Error("should not run"); } });
    const response = await app.inject({ method: "GET", url: "/health/live" });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ status: "ok", service: "tms-next-api" });
  });

  it("reports readiness when database is available", async () => {
    app = await buildApp({ databaseCheck: async () => undefined });
    const response = await app.inject({ method: "GET", url: "/health/ready" });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ status: "ready" });
  });

  it("returns 503 when database is unavailable", async () => {
    app = await buildApp({ databaseCheck: async () => { throw new Error("database down"); } });
    const response = await app.inject({ method: "GET", url: "/health/ready" });
    expect(response.statusCode).toBe(503);
    expect(response.json()).toMatchObject({ status: "not_ready" });
  });
});
