# TMS NEXT — Architecture

## Product boundary
TMS NEXT is a clean-room Android and Windows VPN product with a centralized control plane. This document describes the intended architecture, not a claim that the components are already implemented or production-ready.

## Workspace
- `apps/android`: Kotlin + Jetpack Compose; Android tunnel lifecycle through `VpnService`.
- `apps/windows`: Windows desktop client; native tunnel adapter isolated behind a typed interface.
- `apps/admin`: React + TypeScript Persian RTL administration interface.
- `services/api`: TypeScript API, PostgreSQL persistence, authentication, device and subscription management.
- `packages/contracts`: versioned request/response schemas shared by clients and API.
- `infra`: local development, CI, deployment and operational assets.

## Control plane
The API owns identity, device enrollment and revocation, subscription entitlements, node inventory, configuration delivery, and auditable administrative actions. Client-visible state is derived from server responses and local tunnel-engine state, never from optimistic UI toggles.

## Data and trust boundaries
PostgreSQL is the source of truth for durable application state. Secrets are injected at runtime. Client devices are untrusted; requests are authenticated, validated, rate-limited, and authorized server-side. Administrative operations require role checks and MFA before production use.

## Tunnel data plane
The selected protocol is WireGuard. Android will use the official `com.wireguard.android:tunnel` library through Android's `VpnService` lifecycle. Windows will integrate the official WireGuard embeddable tunnel service rather than binding directly to the lower-level WireGuardNT API. These are selected integration targets, not yet integrated or operational. The control plane must provision per-device keys/configurations and node agents before clients can connect. No client may display Connected until the operating system tunnel is confirmed active and health checks pass.

## Offline behavior
Survival Mode can preserve local diagnostics and queue safe actions for later synchronization. It cannot create internet connectivity when the device has no underlying network.

## Delivery gates
Each platform integration requires unit tests, build checks, security review, and device/OS validation. Until those gates pass, mark it as planned or experimental rather than operational.
