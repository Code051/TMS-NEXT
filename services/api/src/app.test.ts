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

describe("email and password authentication routes", () => {
  let app: FastifyInstance | undefined;
  afterEach(async () => { await app?.close(); app = undefined; });

  it("rejects registration with a weak password before touching the database", async () => {
    app = await buildApp({ databaseCheck: async () => undefined });
    const response = await app.inject({
      method: "POST",
      url: "/v1/auth/register",
      payload: { email: "person@example.com", password: "short", displayName: "Test User" }
    });
    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ error: { code: "INVALID_INPUT" } });
  });

  it("rejects login payloads that contain phone or OTP fields", async () => {
    app = await buildApp({ databaseCheck: async () => undefined });
    const response = await app.inject({
      method: "POST",
      url: "/v1/auth/login",
      payload: { phone: "+989121234567", code: "123456" }
    });
    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ error: { code: "INVALID_INPUT" } });
  });

  it("rejects malformed refresh tokens", async () => {
    app = await buildApp({ databaseCheck: async () => undefined });
    const response = await app.inject({
      method: "POST",
      url: "/v1/auth/refresh",
      payload: { refreshToken: "short" }
    });
    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ error: { code: "INVALID_INPUT" } });
  });
});

describe("authenticated profile endpoint", () => {
  let app: FastifyInstance | undefined;
  afterEach(async () => { await app?.close(); app = undefined; });

  it("requires a bearer access token", async () => {
    app = await buildApp({ databaseCheck: async () => undefined });
    const response = await app.inject({ method: "GET", url: "/v1/auth/me" });
    expect(response.statusCode).toBe(401);
    expect(response.json()).toMatchObject({ error: { code: "UNAUTHORIZED" } });
  });

  it("rejects malformed bearer access tokens", async () => {
    app = await buildApp({ databaseCheck: async () => undefined });
    const response = await app.inject({
      method: "GET",
      url: "/v1/auth/me",
      headers: { authorization: "Bearer not-a-jwt" }
    });
    expect(response.statusCode).toBe(401);
    expect(response.json()).toMatchObject({ error: { code: "INVALID_SESSION" } });
  });
});

describe("admin API access gate", () => {
  let app: FastifyInstance | undefined;
  afterEach(async () => { await app?.close(); app = undefined; });

  it("requires authentication before returning admin metrics", async () => {
    app = await buildApp({ databaseCheck: async () => undefined });
    const response = await app.inject({ method: "GET", url: "/v1/admin/overview" });
    expect(response.statusCode).toBe(401);
    expect(response.json()).toMatchObject({ error: { code: "UNAUTHORIZED" } });
  });

  it("requires authentication before returning node inventory", async () => {
    app = await buildApp({ databaseCheck: async () => undefined });
    const response = await app.inject({ method: "GET", url: "/v1/admin/nodes" });
    expect(response.statusCode).toBe(401);
    expect(response.json()).toMatchObject({ error: { code: "UNAUTHORIZED" } });
  });
});

describe("admin node provisioning access gate", () => {
  let app: FastifyInstance | undefined;
  afterEach(async () => { await app?.close(); app = undefined; });

  it("does not allow anonymous node creation", async () => {
    app = await buildApp({ databaseCheck: async () => undefined });
    const response = await app.inject({
      method: "POST",
      url: "/v1/admin/nodes",
      payload: { code: "eu-01", displayName: "Europe 01", regionCode: "EU" }
    });
    expect(response.statusCode).toBe(401);
    expect(response.json()).toMatchObject({ error: { code: "UNAUTHORIZED" } });
  });
});
