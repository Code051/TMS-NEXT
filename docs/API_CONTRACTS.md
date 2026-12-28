# API contracts

All client-facing endpoints are versioned under `/v1`. JSON request and response bodies use UTF-8. Phone numbers use E.164 format (Iranian numbers are represented with the +98 country code).

## Authentication lifecycle

1. Client submits `POST /v1/auth/otp/request` with a phone number and purpose.
2. API returns an opaque challenge identifier and expiry metadata. It must not reveal whether the phone number already belongs to an account.
3. SMS delivery is performed through a server-side provider adapter. Provider credentials are environment secrets and must never be shipped in Android or Windows clients.
4. Client submits `POST /v1/auth/otp/verify` with challenge ID, code, and device metadata.
5. On successful verification, API creates or resolves the user and registers the device. It issues short-lived access credentials and a rotating refresh credential bound to that device.
6. Logout/revocation invalidates the refresh credential and updates the device registry.

## Security requirements

- OTP codes are short-lived, single-use, hashed at rest, and attempt-limited.
- Challenge issuance and verification are rate-limited by phone, IP, and device signals.
- Responses must not disclose account existence.
- Access tokens are short-lived; refresh credentials are stored hashed and rotated on use.
- Device revocation invalidates its refresh credential.
- Admin endpoints require separate role checks and MFA; client tokens never grant administrative access.
- Do not log OTPs, authorization headers, refresh credentials, or SMS provider responses containing secrets.

## Current implementation boundary

The schemas in `packages/contracts` define validated request/response shapes for client development. They do not imply that OTP delivery, token issuance, or a VPN tunnel is already operational. Those require server-side implementation, provider configuration, integration tests, and device-level verification.
