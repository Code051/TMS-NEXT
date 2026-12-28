export interface D1Result<T = Record<string, unknown>> {
  results: T[];
  success: boolean;
  meta: { changes?: number; last_row_id?: number };
}
export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(columnName?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  run<T = Record<string, unknown>>(): Promise<D1Result<T>>;
}
export interface D1Database {
  prepare(query: string): D1PreparedStatement;
}
export interface Env {
  DB: D1Database;
  AUTH_TOKEN_SECRET: string;
  ADMIN_ORIGIN?: string;
}
type User = { id: string; email: string; display_name: string; role: string; created_at: string };
type Claims = { sub: string; email: string; role: string; sid: string; iat: number; exp: number };
const ACCESS_TTL = 15 * 60;
const REFRESH_TTL = 30 * 24 * 60 * 60;
const PBKDF2_ITERATIONS = 310_000;

function json(data: unknown, status = 200, headers: HeadersInit = {}): Response {
  const responseHeaders = new Headers(headers);
  responseHeaders.set("content-type", "application/json; charset=utf-8");
  responseHeaders.set("cache-control", "no-store");
  responseHeaders.set("x-content-type-options", "nosniff");
  responseHeaders.set("referrer-policy", "no-referrer");
  return new Response(JSON.stringify(data), { status, headers: responseHeaders });
}
function b64url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}
function fromB64url(value: string): Uint8Array {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - value.length % 4) % 4);
  return Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
}
function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(copy).set(bytes);
  return copy;
}
function randomToken(bytes = 48): string {
  const value = new Uint8Array(bytes);
  crypto.getRandomValues(value);
  return b64url(value);
}
async function sha256(value: string): Promise<string> {
  return b64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))));
}
async function passwordHash(password: string): Promise<string> {
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: PBKDF2_ITERATIONS }, material, 256);
  return `pbkdf2$${PBKDF2_ITERATIONS}$${b64url(salt)}$${b64url(new Uint8Array(bits))}`;
}
async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, iterationText, saltText, hashText] = stored.split("$");
  if (scheme !== "pbkdf2" || !iterationText || !saltText || !hashText) return false;
  const iterations = Number(iterationText);
  if (!Number.isSafeInteger(iterations) || iterations < 100_000 || iterations > 1_000_000) return false;
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: toArrayBuffer(fromB64url(saltText)), iterations }, material, 256));
  const expected = fromB64url(hashText);
  if (bits.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < bits.length; i++) diff |= bits[i]! ^ expected[i]!;
  return diff === 0;
}
async function signAccessToken(env: Env, user: User, sessionId: string): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(new TextEncoder().encode(JSON.stringify({ alg: "HS256", typ: "JWT" })));
  const payload: Claims = { sub: user.id, email: user.email, role: user.role, sid: sessionId, iat: now, exp: now + ACCESS_TTL };
  const body = b64url(new TextEncoder().encode(JSON.stringify(payload)));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(env.AUTH_TOKEN_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${header}.${body}`)));
  return `${header}.${body}.${b64url(signature)}`;
}
async function verifyAccessToken(env: Env, token: string): Promise<Claims | null> {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(env.AUTH_TOKEN_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
    if (!await crypto.subtle.verify("HMAC", key, toArrayBuffer(fromB64url(parts[2]!)), new TextEncoder().encode(`${parts[0]}.${parts[1]}`))) return null;
    const claims = JSON.parse(new TextDecoder().decode(fromB64url(parts[1]!))) as Claims;
    if (!claims.sub || !claims.sid || !claims.exp || claims.exp <= Math.floor(Date.now() / 1000)) return null;
    const session = await env.DB.prepare("SELECT id FROM sessions WHERE id = ? AND user_id = ? AND revoked_at IS NULL AND expires_at > ?").bind(claims.sid, claims.sub, new Date().toISOString()).first();
    return session ? claims : null;
  } catch { return null; }
}
async function issueSession(env: Env, user: User): Promise<{ accessToken: string; refreshToken: string; expiresIn: number; user: object }> {
  const sessionId = crypto.randomUUID();
  const refreshToken = randomToken();
  const expiresAt = new Date(Date.now() + REFRESH_TTL * 1000).toISOString();
  await env.DB.prepare("INSERT INTO sessions (id, user_id, refresh_token_hash, expires_at) VALUES (?, ?, ?, ?)").bind(sessionId, user.id, await sha256(refreshToken), expiresAt).run();
  return { accessToken: await signAccessToken(env, user, sessionId), refreshToken, expiresIn: ACCESS_TTL, user: { id: user.id, email: user.email, displayName: user.display_name, role: user.role, createdAt: user.created_at } };
}
function validEmail(value: unknown): value is string {
  return typeof value === "string" && value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}
async function body(request: Request): Promise<Record<string, unknown> | null> {
  try { const value: unknown = await request.json(); return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null; } catch { return null; }
}
async function authenticate(request: Request, env: Env): Promise<Claims | null> {
  const header = request.headers.get("authorization") ?? "";
  return header.startsWith("Bearer ") ? verifyAccessToken(env, header.slice(7)) : null;
}
function cors(request: Request, env: Env): Headers {
  const headers = new Headers();
  const origin = request.headers.get("origin");
  const allowed = new Set([env.ADMIN_ORIGIN, "http://localhost:5173"].filter((x): x is string => !!x));
  if (origin && allowed.has(origin)) {
    headers.set("access-control-allow-origin", origin);
    headers.set("vary", "Origin");
    headers.set("access-control-allow-methods", "GET,POST,DELETE,OPTIONS");
    headers.set("access-control-allow-headers", "authorization,content-type");
    headers.set("access-control-max-age", "86400");
  }
  return headers;
}
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const headers = cors(request, env);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    const url = new URL(request.url);
    const path = url.pathname;
    if ((path.startsWith("/v1/auth/") || path.startsWith("/v1/admin/")) && (typeof env.AUTH_TOKEN_SECRET !== "string" || env.AUTH_TOKEN_SECRET.length < 32)) return json({ error: { code: "AUTH_NOT_CONFIGURED", message: "سرویس احراز هویت هنوز پیکربندی نشده است." } }, 503, headers);
    try {
      if (request.method === "GET" && path === "/health/live") return json({ status: "ok", service: "tms-next-cloudflare-api" }, 200, headers);
      if (request.method === "GET" && path === "/health/ready") {
        await env.DB.prepare("SELECT 1 AS ok").first();
        return json({ status: "ready", dependencies: { database: "available" } }, 200, headers);
      }
      if (request.method === "GET" && path === "/v1/meta") return json({ name: "TMS NEXT Cloudflare API", version: "0.2.0", apiVersion: "v1", authentication: "email_password", dataPlane: "wireguard-node-required" }, 200, headers);

      if (request.method === "POST" && path === "/v1/auth/register") {
        const input = await body(request);
        if (!input || !validEmail(input.email) || typeof input.password !== "string" || input.password.length < 12 || input.password.length > 128 || typeof input.displayName !== "string" || input.displayName.trim().length < 2 || input.displayName.trim().length > 120 || Object.keys(input).some((key) => !["email", "password", "displayName"].includes(key))) return json({ error: { code: "INVALID_INPUT", message: "اطلاعات ثبت‌نام معتبر نیست." } }, 400, headers);
        const email = input.email.trim().toLowerCase();
        const userId = crypto.randomUUID();
        const createdAt = new Date().toISOString();
        try {
          await env.DB.prepare("INSERT INTO users (id,email,password_hash,display_name,role,created_at,updated_at) VALUES (?,?,?,?, 'user',?,?)").bind(userId, email, await passwordHash(input.password), input.displayName.trim(), createdAt, createdAt).run();
        } catch { return json({ error: { code: "EMAIL_ALREADY_REGISTERED", message: "این ایمیل قبلاً ثبت شده است." } }, 409, headers); }
        const user: User = { id: userId, email, display_name: input.displayName.trim(), role: "user", created_at: createdAt };
        return json(await issueSession(env, user), 201, headers);
      }
      if (request.method === "POST" && path === "/v1/auth/login") {
        const input = await body(request);
        if (!input || !validEmail(input.email) || typeof input.password !== "string" || input.password.length < 1 || input.password.length > 128 || Object.keys(input).some((key) => !["email", "password"].includes(key))) return json({ error: { code: "INVALID_INPUT", message: "ایمیل یا رمز عبور معتبر نیست." } }, 400, headers);
        const user = await env.DB.prepare("SELECT id,email,password_hash,display_name,role,created_at FROM users WHERE email = ?").bind(input.email.trim().toLowerCase()).first<User & { password_hash: string }>();
        if (!user || !await verifyPassword(input.password, user.password_hash)) return json({ error: { code: "INVALID_CREDENTIALS", message: "ایمیل یا رمز عبور اشتباه است." } }, 401, headers);
        return json(await issueSession(env, user), 200, headers);
      }
      if (request.method === "POST" && path === "/v1/auth/refresh") {
        const input = await body(request);
        if (!input || typeof input.refreshToken !== "string" || input.refreshToken.length < 32 || input.refreshToken.length > 512) return json({ error: { code: "INVALID_INPUT", message: "توکن تمدید معتبر نیست." } }, 400, headers);
        const tokenHash = await sha256(input.refreshToken);
        const session = await env.DB.prepare("SELECT s.id,s.user_id,u.email,u.display_name,u.role,u.created_at FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.refresh_token_hash=? AND s.revoked_at IS NULL AND s.expires_at>?").bind(tokenHash, new Date().toISOString()).first<{ id: string; user_id: string; email: string; display_name: string; role: string; created_at: string }>();
        if (!session) return json({ error: { code: "INVALID_SESSION", message: "نشست معتبر نیست یا منقضی شده است." } }, 401, headers);
        const revoked = await env.DB.prepare("UPDATE sessions SET revoked_at=? WHERE id=? AND revoked_at IS NULL").bind(new Date().toISOString(), session.id).run();
        if ((revoked.meta.changes ?? 0) !== 1) return json({ error: { code: "INVALID_SESSION", message: "نشست قبلاً تمدید شده است." } }, 401, headers);
        const user: User = { id: session.user_id, email: session.email, display_name: session.display_name, role: session.role, created_at: session.created_at };
        return json(await issueSession(env, user), 200, headers);
      }
      if (request.method === "POST" && path === "/v1/auth/logout") {
        const input = await body(request);
        if (input && typeof input.refreshToken === "string") await env.DB.prepare("UPDATE sessions SET revoked_at=? WHERE refresh_token_hash=? AND revoked_at IS NULL").bind(new Date().toISOString(), await sha256(input.refreshToken)).run();
        return new Response(null, { status: 204, headers });
      }

      if (path === "/v1/devices") {
        const claims = await authenticate(request, env);
        if (!claims) return json({ error: { code: "UNAUTHORIZED", message: "برای ادامه وارد حساب کاربری شوید." } }, 401, headers);
        if (request.method === "GET") {
          const result = await env.DB.prepare("SELECT id,device_name AS deviceName,platform,public_key AS publicKey,status,last_seen_at AS lastSeenAt,created_at AS createdAt FROM devices WHERE user_id=? ORDER BY created_at DESC").bind(claims.sub).all();
          return json({ devices: result.results }, 200, headers);
        }
        if (request.method === "POST") {
          const input = await body(request);
          if (!input || typeof input.deviceName !== "string" || input.deviceName.trim().length < 2 || input.deviceName.trim().length > 120 || (input.platform !== "android" && input.platform !== "windows") || typeof input.publicKey !== "string" || input.publicKey.length !== 44 || Object.keys(input).some((key) => !["deviceName","platform","publicKey"].includes(key))) return json({ error: { code: "INVALID_INPUT", message: "اطلاعات دستگاه معتبر نیست." } }, 400, headers);
          let keyBytes: Uint8Array;
          try { keyBytes = Uint8Array.from(atob(input.publicKey), (char) => char.charCodeAt(0)); } catch { return json({ error: { code: "INVALID_PUBLIC_KEY", message: "کلید عمومی WireGuard معتبر نیست." } }, 400, headers); }
          if (keyBytes.length !== 32 || btoa(String.fromCharCode(...keyBytes)) !== input.publicKey) return json({ error: { code: "INVALID_PUBLIC_KEY", message: "کلید عمومی WireGuard معتبر نیست." } }, 400, headers);
          const count = await env.DB.prepare("SELECT COUNT(*) AS total FROM devices WHERE user_id=? AND status IN ('pending','active')").bind(claims.sub).first<{ total: number }>();
          if ((count?.total ?? 0) >= 10) return json({ error: { code: "DEVICE_LIMIT_REACHED", message: "حداکثر ۱۰ دستگاه فعال یا در انتظار ثبت مجاز است." } }, 409, headers);
          const id = crypto.randomUUID();
          const now = new Date().toISOString();
          try {
            await env.DB.prepare("INSERT INTO devices (id,user_id,device_name,platform,public_key,status,created_at) VALUES (?,?,?,?,?,'pending',?)").bind(id,claims.sub,input.deviceName.trim(),input.platform,input.publicKey,now).run();
            await env.DB.prepare("INSERT INTO audit_events (id,actor_user_id,action,resource_type,resource_id,metadata_json,created_at) VALUES (?,?,?,?,?,?,?)").bind(crypto.randomUUID(),claims.sub,"device.enrolled","device",id,JSON.stringify({ platform: input.platform }),now).run();
          } catch {
            return json({ error: { code: "DEVICE_KEY_EXISTS", message: "این کلید عمومی قبلاً ثبت شده است." } }, 409, headers);
          }
          return json({ device: { id, deviceName: input.deviceName.trim(), platform: input.platform, publicKey: input.publicKey, status: "pending", createdAt: now } }, 201, headers);
        }
      }
      const deviceMatch = path.match(/^\/v1\/devices\/([0-9a-f-]{36})$/i);
      if (request.method === "DELETE" && deviceMatch) {
        const claims = await authenticate(request, env);
        if (!claims) return json({ error: { code: "UNAUTHORIZED", message: "برای ادامه وارد حساب کاربری شوید." } }, 401, headers);
        const now = new Date().toISOString();
        const result = await env.DB.prepare("UPDATE devices SET status='revoked' WHERE id=? AND user_id=? AND status!='revoked'").bind(deviceMatch[1],claims.sub).run();
        if ((result.meta.changes ?? 0) !== 1) return json({ error: { code: "DEVICE_NOT_FOUND", message: "دستگاه پیدا نشد یا قبلاً لغو شده است." } }, 404, headers);
        await env.DB.prepare("INSERT INTO audit_events (id,actor_user_id,action,resource_type,resource_id,created_at) VALUES (?,?,?,?,?,?)").bind(crypto.randomUUID(),claims.sub,"device.revoked","device",deviceMatch[1],now).run();
        return new Response(null, { status: 204, headers });
      }
      if (path.startsWith("/v1/admin/")) {
        const claims = await authenticate(request, env);
        if (!claims) return json({ error: { code: "UNAUTHORIZED", message: "برای ادامه وارد حساب کاربری شوید." } }, 401, headers);
        if (claims.role !== "admin" && claims.role !== "super_admin") return json({ error: { code: "FORBIDDEN", message: "دسترسی مدیر لازم است." } }, 403, headers);
        if (request.method === "GET" && path === "/v1/admin/overview") {
          const [users, nodes, online, subscriptions] = await Promise.all([
            env.DB.prepare("SELECT COUNT(*) AS total FROM users").first<{ total: number }>(),
            env.DB.prepare("SELECT COUNT(*) AS total FROM nodes").first<{ total: number }>(),
            env.DB.prepare("SELECT COUNT(*) AS total FROM nodes WHERE status='online'").first<{ total: number }>(),
            env.DB.prepare("SELECT COUNT(*) AS total FROM subscriptions WHERE status='active' AND expires_at>?").bind(new Date().toISOString()).first<{ total: number }>()
          ]);
          return json({ overview: { totalUsers: users?.total ?? 0, totalNodes: nodes?.total ?? 0, onlineNodes: online?.total ?? 0, activeSubscriptions: subscriptions?.total ?? 0 } }, 200, headers);
        }
        if (request.method === "GET" && path === "/v1/admin/nodes") {
          const result = await env.DB.prepare("SELECT id,code,display_name AS displayName,region_code AS regionCode,status,endpoint_host AS endpointHost,created_at AS createdAt FROM nodes ORDER BY created_at DESC LIMIT 200").all();
          return json({ nodes: result.results }, 200, headers);
        }
        if (request.method === "POST" && path === "/v1/admin/nodes") {
          const input = await body(request);
          if (!input || typeof input.code !== "string" || !/^[A-Za-z0-9._-]{2,64}$/.test(input.code) || typeof input.displayName !== "string" || input.displayName.trim().length < 2 || input.displayName.trim().length > 120 || typeof input.regionCode !== "string" || !/^[A-Za-z0-9-]{2,8}$/.test(input.regionCode.trim()) || (input.endpointHost !== undefined && (typeof input.endpointHost !== "string" || input.endpointHost.length > 255)) || Object.keys(input).some((key) => !["code","displayName","regionCode","endpointHost"].includes(key))) return json({ error: { code: "INVALID_INPUT", message: "اطلاعات سرور معتبر نیست." } }, 400, headers);
          const id = crypto.randomUUID();
          const now = new Date().toISOString();
          try {
            await env.DB.prepare("INSERT INTO nodes (id,code,display_name,region_code,status,endpoint_host,created_at,updated_at) VALUES (?,?,?,?, 'provisioning',?,?,?)").bind(id,input.code,input.displayName.trim(),input.regionCode.trim().toUpperCase(),typeof input.endpointHost === "string" && input.endpointHost.trim() ? input.endpointHost.trim() : null,now,now).run();
            await env.DB.prepare("INSERT INTO audit_events (id,actor_user_id,action,resource_type,resource_id,metadata_json,created_at) VALUES (?,?,?,?,?,?,?)").bind(crypto.randomUUID(),claims.sub,"node.created","node",id,JSON.stringify({ code: input.code, regionCode: input.regionCode }),now).run();
          } catch {
            return json({ error: { code: "NODE_CODE_EXISTS", message: "شناسه این سرور قبلاً ثبت شده است." } }, 409, headers);
          }
          return json({ node: { id, code: input.code, displayName: input.displayName.trim(), regionCode: input.regionCode.trim().toUpperCase(), status: "provisioning", endpointHost: input.endpointHost ?? null, createdAt: now } }, 201, headers);
        }
      }
      if (request.method === "GET" && path === "/v1/auth/me") {
        const claims = await authenticate(request, env);
        if (!claims) return json({ error: { code: "UNAUTHORIZED", message: "نشست معتبر نیست." } }, 401, headers);
        const user = await env.DB.prepare("SELECT id,email,display_name AS displayName,role,created_at AS createdAt FROM users WHERE id=?").bind(claims.sub).first();
        return user ? json({ user }, 200, headers) : json({ error: { code: "UNAUTHORIZED", message: "کاربر یافت نشد." } }, 401, headers);
      }
      return json({ error: { code: "NOT_FOUND", message: "مسیر موردنظر پیدا نشد." } }, 404, headers);
    } catch {
      return json({ error: { code: "INTERNAL_ERROR", message: "خطای داخلی سرویس." } }, 500, headers);
    }
  }
};
