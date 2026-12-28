import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../app.js";
import { pool } from "../db/client.js";

const enabled = process.env.RUN_DB_INTEGRATION === "true";

describe.skipIf(!enabled)("email/password auth integration", () => {
  let app: FastifyInstance;
  const email = `tms-${randomUUID()}@example.test`;
  const password = "TMS-next-Integration-Passphrase-2026";

  beforeAll(async () => {
    app = await buildApp();
  });

  afterAll(async () => {
    await pool.query("DELETE FROM users WHERE email = $1", [email]).catch(() => undefined);
    await app?.close();
    await pool.end();
  });

  it("registers, logs in, verifies, rotates, and revokes a session", async () => {
    const registered = await app.inject({
      method: "POST",
      url: "/v1/auth/register",
      payload: { email: email.toUpperCase(), password, displayName: "Integration User" }
    });
    expect(registered.statusCode).toBe(201);
    const registration = registered.json() as {
      user: { id: string; email: string; role: string };
      accessToken: string; refreshToken: string;
    };
    expect(registration.user.email).toBe(email);
    expect(registration.user.role).toBe("user");
    expect(registration.accessToken).toBeTruthy();

    const duplicate = await app.inject({
      method: "POST",
      url: "/v1/auth/register",
      payload: { email, password, displayName: "Duplicate User" }
    });
    expect(duplicate.statusCode).toBe(409);

    const profile = await app.inject({
      method: "GET",
      url: "/v1/auth/me",
      headers: { authorization: `Bearer ${registration.accessToken}` }
    });
    expect(profile.statusCode).toBe(200);
    expect(profile.json().user).toMatchObject({ id: registration.user.id, role: "user" });

    const badLogin = await app.inject({
      method: "POST",
      url: "/v1/auth/login",
      payload: { email, password: "incorrect-password" }
    });
    expect(badLogin.statusCode).toBe(401);

    const login = await app.inject({
      method: "POST",
      url: "/v1/auth/login",
      payload: { email, password }
    });
    expect(login.statusCode).toBe(200);
    const loginTokens = login.json() as { accessToken: string; refreshToken: string; user: { id: string } };
    expect(loginTokens.user.id).toBe(registration.user.id);

    const refresh = await app.inject({
      method: "POST",
      url: "/v1/auth/refresh",
      payload: { refreshToken: registration.refreshToken }
    });
    expect(refresh.statusCode).toBe(200);
    const rotated = refresh.json() as { accessToken: string; refreshToken: string };

    const replay = await app.inject({
      method: "POST",
      url: "/v1/auth/refresh",
      payload: { refreshToken: registration.refreshToken }
    });
    expect(replay.statusCode).toBe(401);

    const logout = await app.inject({
      method: "POST",
      url: "/v1/auth/logout",
      payload: { refreshToken: rotated.refreshToken }
    });
    expect(logout.statusCode).toBe(204);

    const revokedProfile = await app.inject({
      method: "GET",
      url: "/v1/auth/me",
      headers: { authorization: `Bearer ${rotated.accessToken}` }
    });
    expect(revokedProfile.statusCode).toBe(401);
  });
});
