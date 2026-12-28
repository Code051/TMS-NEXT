# TMS NEXT — Roadmap

A checkbox is marked complete only when the code and its automated verification are present. Device-level and production gates remain open until they are actually exercised.

## Stage 0 — Repository foundation
- [x] Initialize repository and core documentation.
- [x] Add CI for API, admin web, Android, and Windows build targets.
- [ ] Add formatting enforcement and secret scanning.
- [x] Define shared API contracts and configuration conventions.

## Stage 1 — Backend foundation
- [x] TypeScript API bootstrap and health/readiness endpoints.
- [x] PostgreSQL schema, ordered migrations, and migration consistency check.
- [x] Email/password registration and login; no SMS or OTP.
- [x] Scrypt password hashing, short-lived access tokens, rotating refresh sessions, and session revocation.
- [x] Database-backed user/admin/super-admin roles.
- [x] Initial node inventory, admin overview, and audited node creation.
- [x] Automated API tests and PostgreSQL-backed authentication/admin integration test.
- [ ] Device enrollment, device revocation, and device-bound credentials.
- [ ] Subscription entitlement enforcement and configuration delivery.
- [ ] Node agent, health heartbeat, and mutual authentication.

## Stage 2 — Administration console
- [x] Persian RTL React console with admin email/password login.
- [x] Overview metrics and node inventory list/create flows.
- [x] Responsive cyber-luxury interface and CI production build.
- [ ] Device, subscription, and full audit-event views.
- [ ] Granular permissions, MFA, and production admin hardening.

## Stage 3 — Android client
- [x] Kotlin / Jetpack Compose application shell.
- [x] Email/password registration and login connected to the API.
- [x] Refresh-token storage encrypted with Android Keystore.
- [ ] Device registration and server-issued WireGuard configuration.
- [ ] Official WireGuard tunnel library integration through Android VpnService.
- [ ] Verify connect, disconnect, reconnect, and failure states on real devices.

## Stage 4 — Windows client
- [x] .NET 8 WPF desktop application shell.
- [x] Email/password registration and login connected to the API.
- [x] Refresh-token storage protected with Windows DPAPI.
- [ ] Device registration and server-issued WireGuard configuration.
- [ ] Official WireGuard embeddable tunnel service integration.
- [ ] Verify lifecycle, privilege handling, and recovery on supported Windows versions.

## Stage 5 — Production hardening
- [ ] Node-to-control-plane mutual authentication.
- [ ] Secret management, backup/restore drills, monitoring, and alerting.
- [ ] Rate-limit and abuse testing; threat model review.
- [ ] Dependency vulnerability remediation and secret scanning.
- [ ] End-to-end tests, signed release packages, and deployment artifacts.
- [ ] Real-device and production network verification.
