import { createHash, createHmac, randomBytes, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import { pool } from "../db/client.js";
import { env } from "../config/env.js";

const scryptAsync = (password: string, salt: Buffer, keyLength: number): Promise<Buffer> => new Promise((resolve, reject) => {
  scrypt(password, salt, keyLength, { N: 32768, r: 8, p: 1, maxmem: 128 * 1024 * 1024 }, (error, derivedKey) => {
    if (error) reject(error);
    else resolve(derivedKey);
  });
});
const ACCESS_TTL_SECONDS = 15 * 60;
const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000;

async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const derived = await scryptAsync(password, salt, 64) as Buffer;
  return `scrypt$32768$8$1$${salt.toString("base64url")}$${derived.toString("base64url")}`;
}

async function verifyPassword(password: string, encoded: string): Promise<boolean> {
  const [algorithm, n, r, p, saltText, hashText] = encoded.split("$");
  if (algorithm !== "scrypt" || n !== "32768" || r !== "8" || p !== "1" || !saltText || !hashText) return false;
  try {
    const expected = Buffer.from(hashText, "base64url");
    const actual = await scryptAsync(password, Buffer.from(saltText, "base64url"), expected.length) as Buffer;
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  } catch { return false; }
}

function digest(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function createAccessToken(userId: string, sessionId: string): string {
  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(JSON.stringify({ sub: userId, sid: sessionId, iat: now, exp: now + ACCESS_TTL_SECONDS })).toString("base64url");
  const input = `${header}.${payload}`;
  const signature = createHmac("sha256", env.AUTH_TOKEN_SECRET).update(input).digest("base64url");
  return `${input}.${signature}`;
}

async function issueSession(userId: string) {
  const sessionId = randomUUID();
  const refreshToken = randomBytes(48).toString("base64url");
  const expiresAt = new Date(Date.now() + REFRESH_TTL_MS);
  await pool.query(
    "INSERT INTO sessions (id, user_id, refresh_token_hash, expires_at) VALUES ($1, $2, $3, $4)",
    [sessionId, userId, digest(refreshToken), expiresAt]
  );
  return { accessToken: createAccessToken(userId, sessionId), refreshToken, tokenType: "Bearer", expiresIn: ACCESS_TTL_SECONDS };
}

export async function registerWithPassword(input: { email: string; password: string; displayName: string }) {
  const passwordHash = await hashPassword(input.password);
  const result = await pool.query(
    "INSERT INTO users (email, password_hash, display_name) VALUES ($1, $2, $3) RETURNING id, email, display_name AS \"displayName\", created_at AS \"createdAt\"",
    [input.email, passwordHash, input.displayName]
  );
  const user = result.rows[0] as { id: string; email: string; displayName: string; createdAt: Date };
  const tokens = await issueSession(user.id);
  return { user: { ...user, createdAt: user.createdAt.toISOString() }, ...tokens };
}

export async function loginWithPassword(input: { email: string; password: string }) {
  const result = await pool.query(
    "SELECT id, email, password_hash, display_name AS \"displayName\", created_at AS \"createdAt\" FROM users WHERE email = $1 LIMIT 1",
    [input.email]
  );
  const user = result.rows[0] as { id: string; email: string; password_hash: string; displayName: string; createdAt: Date } | undefined;
  if (!user || !(await verifyPassword(input.password, user.password_hash))) return null;
  const tokens = await issueSession(user.id);
  return { user: { id: user.id, email: user.email, displayName: user.displayName, createdAt: user.createdAt.toISOString() }, ...tokens };
}

export async function rotateRefreshToken(refreshToken: string) {
  const oldHash = digest(refreshToken);
  const nextToken = randomBytes(48).toString("base64url");
  const nextHash = digest(nextToken);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const selected = await client.query(
      "SELECT id, user_id FROM sessions WHERE refresh_token_hash = $1 AND revoked_at IS NULL AND expires_at > now() FOR UPDATE",
      [oldHash]
    );
    const session = selected.rows[0] as { id: string; user_id: string } | undefined;
    if (!session) { await client.query("ROLLBACK"); return null; }
    const updated = await client.query(
      "UPDATE sessions SET refresh_token_hash = $1, expires_at = $2 WHERE id = $3 AND refresh_token_hash = $4 AND revoked_at IS NULL RETURNING id",
      [nextHash, new Date(Date.now() + REFRESH_TTL_MS), session.id, oldHash]
    );
    if (updated.rowCount !== 1) { await client.query("ROLLBACK"); return null; }
    const userResult = await client.query(
      "SELECT id, email, display_name AS \"displayName\", created_at AS \"createdAt\" FROM users WHERE id = $1",
      [session.user_id]
    );
    await client.query("COMMIT");
    const user = userResult.rows[0] as { id: string; email: string; displayName: string; createdAt: Date };
    return {
      user: { ...user, createdAt: user.createdAt.toISOString() },
      accessToken: createAccessToken(user.id, session.id),
      refreshToken: nextToken,
      tokenType: "Bearer",
      expiresIn: ACCESS_TTL_SECONDS
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally { client.release(); }
}

export async function revokeRefreshToken(refreshToken: string): Promise<void> {
  await pool.query("UPDATE sessions SET revoked_at = now() WHERE refresh_token_hash = $1 AND revoked_at IS NULL", [digest(refreshToken)]);
}
