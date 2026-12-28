# TMS NEXT — Roadmap

## Stage 0 — Repository foundation
- [x] Initialize repository and core documentation.
- [ ] Add CI, formatting, linting, and secret scanning.
- [ ] Define shared API contracts and configuration conventions.

## Stage 1 — Backend foundation
- [ ] TypeScript API bootstrap and health/readiness endpoints.
- [ ] PostgreSQL schema and migrations.
- [ ] Authentication, device enrollment, revocation, and audit events.
- [ ] Subscription entitlement and node inventory models.
- [ ] Unit and integration tests.

## Stage 2 — Administration console
- [ ] Secure admin authentication, RBAC, and MFA gate.
- [ ] Device, subscription, node, and audit views.
- [ ] Persian RTL layout and accessibility checks.

## Stage 3 — Android client
- [ ] Kotlin / Jetpack Compose application shell.
- [ ] Secure authentication and device registration.
- [ ] Android `VpnService` tunnel lifecycle integration.
- [ ] Verify connect, disconnect, reconnect, and failure states on real devices.

## Stage 4 — Windows client
- [ ] Windows desktop application shell.
- [ ] Secure authentication and device registration.
- [ ] Native tunnel adapter integration.
- [ ] Verify lifecycle and recovery on supported Windows versions.

## Stage 5 — Production hardening
- [ ] Node-to-control-plane mutual authentication.
- [ ] Secret management, backup/restore drills, monitoring, and alerting.
- [ ] Rate-limit and abuse testing; threat model review.
- [ ] End-to-end tests and release artifacts for supported platforms.

A stage is complete only when its code, automated checks, and required runtime validation have evidence recorded in the repository.
