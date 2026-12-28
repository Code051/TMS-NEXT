# Cloudflare deployment — TMS NEXT

This directory contains the Cloudflare Workers control-plane API and D1 migrations. It does **not** contain a WireGuard exit node. Cloudflare Workers cannot act as the general-purpose WireGuard internet egress server; a separately hosted WireGuard node is still required for public-internet VPN traffic.

## Resources
- Worker: `tms-next-api`
- D1 database: `tms-next-prod`
- Admin console: Cloudflare Pages project `tms-next-admin`

## One-time Cloudflare setup
1. Create a D1 database named `tms-next-prod` in the Cloudflare dashboard (Workers & Pages → D1 SQL database → Create).
2. Copy its database ID and replace the placeholder in `wrangler.toml`, or store it as GitHub Actions secret `CLOUDFLARE_D1_DATABASE_ID` (the deploy workflow replaces the placeholder at deploy time).
3. Create a Cloudflare API token scoped to the intended account with Workers Scripts:Edit, Cloudflare Pages:Edit, D1:Edit, and Account Settings:Read permissions. KV permission is not currently required.
4. Add these GitHub repository secrets:
   - `CLOUDFLARE_API_TOKEN`
   - `CLOUDFLARE_ACCOUNT_ID`
   - `CLOUDFLARE_D1_DATABASE_ID`
   - `TMS_AUTH_TOKEN_SECRET` (random secret of at least 32 bytes; generate locally, never commit it)
5. Add repository variable `TMS_API_BASE_URL` after the Worker has deployed, e.g. `https://tms-next-api.<your-subdomain>.workers.dev` (required for the admin console to call the API).
6. Push to `main` or run the **Cloudflare Deploy** workflow manually.

The workflow applies D1 migrations before deploying the Worker. It deploys the admin site to Pages. The first Pages deployment may require creating the Pages project once in the dashboard if the account does not allow Wrangler to create it automatically.

## Local development
From repository root:
```bash
npm install
cd cloudflare/worker
npx wrangler d1 migrations apply tms-next-prod --local
npx wrangler dev
```

Set a local secret in `cloudflare/worker/.dev.vars` (never commit it):
```
AUTH_TOKEN_SECRET=replace-with-a-long-random-local-secret
```

## Current API surface
- `GET /health/live`
- `GET /health/ready`
- `GET /v1/meta`
- `POST /v1/auth/register` — email, password (12–128 chars), displayName
- `POST /v1/auth/login` — email and password
- `POST /v1/auth/refresh` — rotating refresh token
- `POST /v1/auth/logout` — revoke refresh token
- `GET /v1/auth/me` — authenticated profile

Passwords are hashed with PBKDF2-HMAC-SHA-256 and per-user random salts. Access tokens are short-lived HMAC-signed JWTs tied to revocable sessions. The public API never accepts role assignment. Promote the first administrator only through a controlled database operation after verifying ownership of the Cloudflare account.

## Production gates not yet met
- Configure rate limiting/WAF rules and alerting.
- Configure `ADMIN_ORIGIN` to the final Pages origin and verify CORS.
- Add administrator bootstrap procedure and MFA.
- Implement device enrollment, subscriptions, node agent and configuration delivery in the Worker.
- Provision and test a separate WireGuard egress node.
- Complete Android and Windows tunnel integration and end-to-end traffic tests.
