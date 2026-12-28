# API contracts

All client-facing endpoints are versioned under `/v1`. JSON request and response bodies use UTF-8.

## Authentication lifecycle

Authentication is email-and-password only. Phone numbers, SMS, and one-time codes are not part of registration or login.

- `POST /v1/auth/register`: `{ "email", "password", "displayName" }`. Passwords must be at least 12 characters. On success, returns the profile, a 15-minute bearer access token, and a random refresh token.
- `POST /v1/auth/login`: `{ "email", "password" }`. Invalid email/password combinations return the same generic 401 response.
- `POST /v1/auth/refresh`: `{ "refreshToken" }`. Rotates the refresh token and returns a new access/refresh pair.
- `POST /v1/auth/logout`: `{ "refreshToken" }`. Revokes the supplied refresh session.
- `GET /v1/auth/me`: requires `Authorization: Bearer <accessToken>` and returns the current profile only if the token signature, expiry, and active database session are valid.
- `GET /v1/admin/overview`: admin/super-admin only; returns aggregate user, node, online-node, and active-subscription counts.
- `GET /v1/admin/nodes`: admin/super-admin only; returns the latest 200 node inventory records.
- `POST /v1/admin/nodes`: admin/super-admin only; creates a node in `provisioning` state and writes an audit event in the same database transaction.
- `GET /health/live`, `GET /health/ready`, and `GET /v1/meta` provide liveness, dependency readiness, and API metadata.

Email addresses are trimmed and normalized to lowercase. Passwords are never stored or logged in plaintext. Password hashes use scrypt with a unique random salt and explicit cost parameters. Refresh tokens are random, stored only as SHA-256 hashes, and rotated transactionally. Access tokens are short-lived HS256 JWTs signed with a server-side secret.

## Security requirements and current boundaries

- Registration, login, and refresh endpoints have dedicated rate limits.
- Do not log passwords, authorization headers, refresh credentials, or password-reset tokens.
- Production requires a unique `AUTH_TOKEN_SECRET` of at least 32 characters and a secured PostgreSQL connection.
- Password recovery is not implemented yet; when added, it must use verified email with single-use, short-lived, hashed reset tokens. No SMS or phone verification.
- Device revocation must invalidate associated refresh sessions; this integration is not implemented yet.
- Admin endpoints check the database-backed `user` / `admin` / `super_admin` role. MFA is not implemented yet; admin accounts must be promoted manually by an operator through a protected database session.
- VPN tunnel connectivity is a separate capability and requires device-level verification.

## Database migration

Run migrations in order against an empty development database:
1. `0000_initial.sql` creates the initial scaffold.
2. `0001_email_password_auth.sql` is a compatibility no-op; the clean-room baseline already contains email/password identity and refresh sessions.
3. `0002_user_roles.sql` adds the role column used by admin authorization.

The second migration assumes the initial scaffold has no real user records. Back up any database with data before applying it.
