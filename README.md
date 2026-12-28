# TMS NEXT

A clean-room, cross-platform VPN product for Android and Windows.

## Project status

This repository is in the foundation phase. The API, clients, and tunnel integrations will be implemented and verified in staged increments. A UI state must never claim a VPN tunnel is connected unless the native tunnel reports a verified active connection.

## Planned workspace

- `apps/admin` — Persian RTL administration console
- `apps/android` — Kotlin / Jetpack Compose client using Android `VpnService`
- `apps/windows` — Windows desktop client and native tunnel integration
- `services/api` — TypeScript API and PostgreSQL persistence
- `packages/contracts` — shared API contracts
- `infra` — deployment and operational configuration
- `docs` — architecture, roadmap, and security documentation

## Development principles

- No committed secrets; use environment variables and secret management.
- Real tunnel status only; no simulated VPN connection.
- Least-privilege administration, device revocation, audit trails, and rate limits.
- Automated formatting, static checks, tests, and build verification.
- Survival Mode may queue local actions and diagnostics offline; it cannot provide internet access without a network.

## License

All rights reserved until a license is explicitly selected.
