# Security Baseline

- Never commit API keys, passwords, private keys, signing material, or production connection strings.
- Validate all external input at API boundaries and apply authorization on every protected operation.
- Use email/password authentication; password hashes use scrypt with unique salts and passwords are never logged or stored in plaintext.
- Require a unique production AUTH_TOKEN_SECRET (at least 32 characters) and keep it in a secret manager.
- Use short-lived access credentials and rotate/revoke refresh sessions and device credentials.
- Enforce role-based admin access, MFA, audit logging, and rate limits before production exposure.
- Protect node communication with authenticated transport and rotate node credentials.
- Keep client secrets out of distributed mobile and desktop binaries.
- Treat device and tunnel state as untrusted until confirmed by the operating system and health checks.
- Run dependency, static analysis, secret scanning, and vulnerability checks in CI.
- Document incident response, backup, restore, and key-rotation procedures before production.

This is an initial baseline, not a completed security certification or production-readiness claim.
