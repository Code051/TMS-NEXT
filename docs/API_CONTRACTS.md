# API contracts

All client-facing endpoints are versioned under `/v1`. JSON request and response bodies use UTF-8.

## Authentication lifecycle

1. A client registers with `POST /v1/auth/register`, providing an email address, a password, and a display name.
2. A returning client signs in with `POST /v1/auth/login`, providing email and password.
3. On success, the API issues a short-lived access token and a rotating refresh token. Refresh tokens are stored only as hashes server-side.
4. `POST /v1/auth/refresh` rotates the refresh token; the previous token is invalidated.
5. `POST /v1/auth/logout` revokes the active refresh session.

Email addresses are normalized to lowercase. Passwords must contain at least 12 characters and are never stored or logged in plaintext. Password hashing must use a memory-hard password hashing algorithm (Argon2id preferred; scrypt is an acceptable built-in fallback) with unique salts and parameters kept current.

## Security requirements

- Login failures must use generic messages that do not disclose whether an email is registered.
- Apply rate limits to registration, login, refresh, and password recovery endpoints.
- Access tokens are short-lived; refresh credentials are random, hashed at rest, and rotated on use.
- Password recovery must use a verified email workflow with single-use, short-lived, hashed reset tokens. No SMS or phone-number verification is part of authentication.
- Device revocation invalidates associated refresh sessions.
- Admin endpoints require separate role checks and MFA; client tokens never grant administrative access.
- Do not log passwords, authorization headers, refresh credentials, or password-reset tokens.

## Current implementation boundary

The shared schemas and database model establish the email/password authentication contract. Authentication endpoints, secure password hashing, token issuance/rotation, email delivery for password recovery, and client integration must be implemented and integration-tested before being considered operational. VPN tunnel connectivity is a separate capability and requires device-level verification.
