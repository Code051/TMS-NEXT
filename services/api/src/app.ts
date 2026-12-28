import Fastify, { type FastifyInstance } from "fastify";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import { z } from "zod";
import { env } from "./config/env.js";
import { checkDatabase, pool } from "./db/client.js";
import { authenticateAccessToken, loginWithPassword, registerWithPassword, revokeRefreshToken, rotateRefreshToken } from "./auth/service.js";

const emailSchema = z.string().trim().email().max(254).transform((value) => value.toLowerCase());
const registerBody = z.object({
  email: emailSchema,
  password: z.string().min(12).max(128),
  displayName: z.string().trim().min(2).max(120)
}).strict();
const loginBody = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128)
}).strict();
const refreshBody = z.object({ refreshToken: z.string().min(32).max(512) }).strict();
const createNodeBody = z.object({
  code: z.string().trim().min(2).max(64).regex(/^[A-Za-z0-9._-]+$/),
  displayName: z.string().trim().min(2).max(120),
  regionCode: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{2,8}$/),
  endpointHost: z.string().trim().min(1).max(255).optional()
}).strict();

export interface AppOptions { databaseCheck?: () => Promise<void>; }

export async function buildApp(options: AppOptions = {}): Promise<FastifyInstance> {
  const app = Fastify({
    logger: { level: env.LOG_LEVEL, redact: ["req.headers.authorization", "req.headers.cookie", "req.body.password", "req.body.refreshToken"] },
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
  app.get("/v1/meta", async () => ({ name: "TMS NEXT API", version: "0.1.0", apiVersion: "v1", authentication: "email_password" }));

  app.post("/v1/auth/register", { config: { rateLimit: { max: 5, timeWindow: "15 minutes" } } }, async (request, reply) => {
    const parsed = registerBody.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: { code: "INVALID_INPUT", message: "اطلاعات ثبت‌نام معتبر نیست." } });
    try {
      const result = await registerWithPassword(parsed.data);
      return reply.code(201).send(result);
    } catch (error) {
      if (typeof error === "object" && error !== null && "code" in error && error.code === "23505") {
        return reply.code(409).send({ error: { code: "EMAIL_ALREADY_REGISTERED", message: "این ایمیل قبلاً ثبت شده است." } });
      }
      request.log.error({ err: error }, "Registration failed");
      return reply.code(500).send({ error: { code: "REGISTRATION_FAILED", message: "ثبت‌نام در حال حاضر انجام نشد." } });
    }
  });

  app.post("/v1/auth/login", { config: { rateLimit: { max: 8, timeWindow: "15 minutes" } } }, async (request, reply) => {
    const parsed = loginBody.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: { code: "INVALID_INPUT", message: "ایمیل یا رمز عبور معتبر نیست." } });
    try {
      const result = await loginWithPassword(parsed.data);
      if (!result) return reply.code(401).send({ error: { code: "INVALID_CREDENTIALS", message: "ایمیل یا رمز عبور اشتباه است." } });
      return reply.send(result);
    } catch (error) {
      request.log.error({ err: error }, "Login failed");
      return reply.code(500).send({ error: { code: "LOGIN_FAILED", message: "ورود در حال حاضر انجام نشد." } });
    }
  });

  app.post("/v1/auth/refresh", { config: { rateLimit: { max: 20, timeWindow: "15 minutes" } } }, async (request, reply) => {
    const parsed = refreshBody.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: { code: "INVALID_INPUT", message: "توکن تمدید معتبر نیست." } });
    try {
      const result = await rotateRefreshToken(parsed.data.refreshToken);
      if (!result) return reply.code(401).send({ error: { code: "INVALID_SESSION", message: "نشست معتبر نیست یا منقضی شده است." } });
      return reply.send(result);
    } catch (error) {
      request.log.error({ err: error }, "Session refresh failed");
      return reply.code(500).send({ error: { code: "REFRESH_FAILED", message: "تمدید نشست در حال حاضر انجام نشد." } });
    }
  });

  app.get("/v1/auth/me", async (request, reply) => {
    const authorization = request.headers.authorization;
    if (!authorization?.startsWith("Bearer ")) {
      return reply.code(401).send({ error: { code: "UNAUTHORIZED", message: "برای ادامه وارد حساب کاربری شوید." } });
    }
    const user = await authenticateAccessToken(authorization.slice(7));
    if (!user) return reply.code(401).send({ error: { code: "INVALID_SESSION", message: "نشست معتبر نیست یا منقضی شده است." } });
    return reply.send({ user });
  });

  app.get("/v1/admin/overview", async (request, reply) => {
    const authorization = request.headers.authorization;
    if (!authorization?.startsWith("Bearer ")) return reply.code(401).send({ error: { code: "UNAUTHORIZED", message: "برای ادامه وارد حساب کاربری شوید." } });
    const actor = await authenticateAccessToken(authorization.slice(7));
    if (!actor) return reply.code(401).send({ error: { code: "INVALID_SESSION", message: "نشست معتبر نیست یا منقضی شده است." } });
    if (actor.role !== "admin" && actor.role !== "super_admin") return reply.code(403).send({ error: { code: "FORBIDDEN", message: "دسترسی مدیر لازم است." } });
    const result = await pool.query(`
      SELECT
        (SELECT count(*)::int FROM users) AS "totalUsers",
        (SELECT count(*)::int FROM nodes) AS "totalNodes",
        (SELECT count(*)::int FROM nodes WHERE status = 'online') AS "onlineNodes",
        (SELECT count(*)::int FROM subscriptions WHERE status = 'active' AND expires_at > now()) AS "activeSubscriptions"
    `);
    return reply.send({ overview: result.rows[0] });
  });

  app.get("/v1/admin/nodes", async (request, reply) => {
    const authorization = request.headers.authorization;
    if (!authorization?.startsWith("Bearer ")) return reply.code(401).send({ error: { code: "UNAUTHORIZED", message: "برای ادامه وارد حساب کاربری شوید." } });
    const actor = await authenticateAccessToken(authorization.slice(7));
    if (!actor) return reply.code(401).send({ error: { code: "INVALID_SESSION", message: "نشست معتبر نیست یا منقضی شده است." } });
    if (actor.role !== "admin" && actor.role !== "super_admin") return reply.code(403).send({ error: { code: "FORBIDDEN", message: "دسترسی مدیر لازم است." } });
    const result = await pool.query('SELECT id, code, display_name AS "displayName", region_code AS "regionCode", status, endpoint_host AS "endpointHost", created_at AS "createdAt" FROM nodes ORDER BY created_at DESC LIMIT 200');
    return reply.send({ nodes: result.rows });
  });

  app.post("/v1/admin/nodes", async (request, reply) => {
    const authorization = request.headers.authorization;
    if (!authorization?.startsWith("Bearer ")) return reply.code(401).send({ error: { code: "UNAUTHORIZED", message: "برای ادامه وارد حساب کاربری شوید." } });
    const actor = await authenticateAccessToken(authorization.slice(7));
    if (!actor) return reply.code(401).send({ error: { code: "INVALID_SESSION", message: "نشست معتبر نیست یا منقضی شده است." } });
    if (actor.role !== "admin" && actor.role !== "super_admin") return reply.code(403).send({ error: { code: "FORBIDDEN", message: "دسترسی مدیر لازم است." } });
    const parsed = createNodeBody.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: { code: "INVALID_INPUT", message: "اطلاعات سرور معتبر نیست." } });
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const inserted = await client.query(
        'INSERT INTO nodes (code, display_name, region_code, endpoint_host) VALUES ($1, $2, $3, $4) RETURNING id, code, display_name AS "displayName", region_code AS "regionCode", status, endpoint_host AS "endpointHost", created_at AS "createdAt"',
        [parsed.data.code, parsed.data.displayName, parsed.data.regionCode, parsed.data.endpointHost ?? null]
      );
      const node = inserted.rows[0];
      await client.query(
        "INSERT INTO audit_events (actor_user_id, action, resource_type, resource_id, metadata) VALUES ($1, $2, $3, $4, $5)",
        [actor.id, "node.created", "node", node.id, JSON.stringify({ code: node.code, regionCode: node.regionCode })]
      );
      await client.query("COMMIT");
      return reply.code(201).send({ node });
    } catch (error) {
      await client.query("ROLLBACK");
      if (typeof error === "object" && error !== null && "code" in error && error.code === "23505") {
        return reply.code(409).send({ error: { code: "NODE_CODE_EXISTS", message: "شناسه این سرور قبلاً ثبت شده است." } });
      }
      request.log.error({ err: error }, "Node creation failed");
      return reply.code(500).send({ error: { code: "NODE_CREATE_FAILED", message: "ثبت سرور انجام نشد." } });
    } finally {
      client.release();
    }
  });

  app.post("/v1/auth/logout", async (request, reply) => {
    const parsed = refreshBody.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: { code: "INVALID_INPUT", message: "توکن نشست معتبر نیست." } });
    await revokeRefreshToken(parsed.data.refreshToken);
    return reply.code(204).send();
  });


  // Device enrollment stores only the WireGuard public key. Private keys must remain on the client.
  app.post("/v1/devices", { config: { rateLimit: { max: 10, timeWindow: "15 minutes" } } }, async (request, reply) => {
    const authorization = request.headers.authorization;
    if (!authorization?.startsWith("Bearer ")) return reply.code(401).send({ error: { code: "UNAUTHORIZED", message: "برای ادامه وارد حساب کاربری شوید." } });
    const actor = await authenticateAccessToken(authorization.slice(7));
    if (!actor) return reply.code(401).send({ error: { code: "INVALID_SESSION", message: "نشست معتبر نیست یا منقضی شده است." } });
    const body = z.object({
      deviceName: z.string().trim().min(2).max(120),
      platform: z.enum(["android", "windows"]),
      publicKey: z.string().regex(/^[A-Za-z0-9+/]{43}=$/, "Invalid WireGuard public key")
    }).strict().safeParse(request.body);
    if (!body.success) return reply.code(400).send({ error: { code: "INVALID_INPUT", message: "اطلاعات دستگاه یا کلید عمومی معتبر نیست." } });
    try {
      const count = await pool.query("SELECT count(*)::int AS total FROM devices WHERE user_id = $1 AND status <> 'revoked'", [actor.id]);
      if ((count.rows[0] as { total: number }).total >= 5) return reply.code(409).send({ error: { code: "DEVICE_LIMIT_REACHED", message: "حداکثر ۵ دستگاه فعال مجاز است." } });
      const inserted = await pool.query(
        'INSERT INTO devices (user_id, device_name, platform, public_key, status) VALUES ($1, $2, $3, $4, \'pending\') RETURNING id, device_name AS "deviceName", platform, status, created_at AS "createdAt"',
        [actor.id, body.data.deviceName, body.data.platform, body.data.publicKey]
      );
      const device = inserted.rows[0];
      await pool.query(
        "INSERT INTO audit_events (actor_user_id, action, resource_type, resource_id, metadata) VALUES ($1, 'device.enrolled', 'device', $2, $3)",
        [actor.id, (device as { id: string }).id, JSON.stringify({ platform: body.data.platform })]
      );
      return reply.code(201).send({ device });
    } catch (error) {
      if (typeof error === "object" && error !== null && "code" in error && error.code === "23505") return reply.code(409).send({ error: { code: "DEVICE_KEY_EXISTS", message: "این کلید عمومی قبلاً ثبت شده است." } });
      request.log.error({ err: error }, "Device enrollment failed");
      return reply.code(500).send({ error: { code: "DEVICE_ENROLLMENT_FAILED", message: "ثبت دستگاه انجام نشد." } });
    }
  });

  app.get("/v1/devices", async (request, reply) => {
    const authorization = request.headers.authorization;
    if (!authorization?.startsWith("Bearer ")) return reply.code(401).send({ error: { code: "UNAUTHORIZED", message: "برای ادامه وارد حساب کاربری شوید." } });
    const actor = await authenticateAccessToken(authorization.slice(7));
    if (!actor) return reply.code(401).send({ error: { code: "INVALID_SESSION", message: "نشست معتبر نیست یا منقضی شده است." } });
    const result = await pool.query(
      'SELECT id, device_name AS "deviceName", platform, public_key AS "publicKey", status, last_seen_at AS "lastSeenAt", created_at AS "createdAt" FROM devices WHERE user_id = $1 ORDER BY created_at DESC',
      [actor.id]
    );
    return reply.send({ devices: result.rows });
  });

  app.delete("/v1/devices/:deviceId", async (request, reply) => {
    const authorization = request.headers.authorization;
    if (!authorization?.startsWith("Bearer ")) return reply.code(401).send({ error: { code: "UNAUTHORIZED", message: "برای ادامه وارد حساب کاربری شوید." } });
    const actor = await authenticateAccessToken(authorization.slice(7));
    if (!actor) return reply.code(401).send({ error: { code: "INVALID_SESSION", message: "نشست معتبر نیست یا منقضی شده است." } });
    const params = z.object({ deviceId: z.string().uuid() }).safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: { code: "INVALID_INPUT", message: "شناسه دستگاه معتبر نیست." } });
    const result = await pool.query(
      "UPDATE devices SET status = 'revoked' WHERE id = $1 AND user_id = $2 AND status <> 'revoked' RETURNING id",
      [params.data.deviceId, actor.id]
    );
    if (result.rowCount !== 1) return reply.code(404).send({ error: { code: "DEVICE_NOT_FOUND", message: "دستگاه پیدا نشد." } });
    await pool.query(
      "INSERT INTO audit_events (actor_user_id, action, resource_type, resource_id) VALUES ($1, 'device.revoked', 'device', $2)",
      [actor.id, params.data.deviceId]
    );
    return reply.code(204).send();
  });

  return app;
}
