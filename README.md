# TMS NEXT

A clean-room, cross-platform VPN product for Android and Windows.

## Project status

This repository is in the foundation phase. The email/password API, initial Persian admin console, and native Android/Windows authentication shells are under automated build verification. Native VPN tunnel engines, server agents, production deployment, and signed release packages are not complete yet. A UI state must never claim a VPN tunnel is connected unless the native tunnel reports a verified active connection.

## Planned workspace

- `apps/admin` — Persian RTL administration console
- `apps/android` — Kotlin / Jetpack Compose client using Android `VpnService`
- `apps/windows` — Windows desktop client and native tunnel integration
- `services/api` — TypeScript API and PostgreSQL persistence
- `packages/contracts` — shared API contracts
- `infra` — deployment and operational configuration
- `docs` — architecture, roadmap, and security documentation

## Local development

- Start PostgreSQL: `docker compose -f infra/docker-compose.yml up -d`.
- Install workspace dependencies from the repository root: `npm install`.
- Start the API: `npm run dev:api`.
- Start the admin console in another terminal: `npm run dev -w @tms-next/admin`.
- Build the Windows desktop client on Windows with .NET 8: `dotnet build apps/windows/TMSNext.Desktop.csproj --configuration Release`.
- Build the Android debug APK from `apps/android`: `gradle :app:assembleDebug`. Set `-PTMS_API_BASE_URL=https://your-api-host/` for a deployed HTTPS API.
- Set `TMS_API_BASE_URL` to the HTTPS API origin before distributing the Windows client. Its refresh token is protected with Windows DPAPI.
- Apply database migrations in order before using authentication or admin APIs. The Vite dev server proxies `/v1` requests to `http://127.0.0.1:8080` by default; set `API_PROXY_TARGET` to override it.

## Development principles

- No committed secrets; use environment variables and secret management.
- Real tunnel status only; no simulated VPN connection.
- Least-privilege administration, device revocation, audit trails, and rate limits.
- Automated formatting, static checks, tests, and build verification.
- Survival Mode may queue local actions and diagnostics offline; it cannot provide internet access without a network.

## License

All rights reserved until a license is explicitly selected.
