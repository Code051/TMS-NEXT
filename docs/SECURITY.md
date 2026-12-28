# Security Baseline

- Never commit API keys, passwords, private keys, signing material, or production connection strings.
- Validate all external input at API boundaries and apply authorization on every protected operation.
- Use short-lived access credentials and rotate/revoke refresh sessions and device credentials.
- Store passwords with a modern adaptive password hash if password authentication is introduced.
- Enforce role-based admin access, MFA, audit logging, and rate limits before production exposure.
- Protect node communication with authenticated transport and rotate node credentials.
- Keep client secrets out of distributed mobile and desktop binaries.
- Treat device and tunnel state as untrusted until confirmed by the operating system and health checks.
- Run dependency, static analysis, secret scanning, and vulnerability checks in CI.
- Document incident response, backup, restore, and key-rotation procedures before production.

This is an initial baseline, not a completed security certification or production-readiness claim.
