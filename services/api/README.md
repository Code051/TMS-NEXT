# TMS NEXT API

## Requirements
- Node.js 22+
- npm 10+
- Docker Compose for local PostgreSQL

## Local setup
1. Copy the root .env.example to .env and set a local DATABASE_URL.
2. Start PostgreSQL: docker compose -f infra/docker-compose.yml up -d.
3. Install dependencies from the repository root: npm install.
4. Start the API: npm run dev:api.

## Authentication endpoints
- `POST /v1/auth/register` — email, password (12+ characters), and display name.
- `POST /v1/auth/login` — email and password.
- `POST /v1/auth/refresh` — rotates a refresh token.
- `POST /v1/auth/logout` — revokes the supplied refresh session.
- `GET /v1/auth/me` — returns the current profile only when the bearer token and backing session are both valid.

The API uses no SMS or OTP login. Production requires a unique AUTH_TOKEN_SECRET and a secured PostgreSQL connection. Run migrations before starting the API.

## Admin bootstrap

There is intentionally no public self-service admin promotion endpoint. After creating the first account and applying migrations, promote the trusted operator from a secured database session:

```sql
UPDATE users
SET role = 'super_admin', updated_at = now()
WHERE email = 'your-admin-email@example.com';
```

Replace the example email with the exact account email. Keep database credentials private. Multi-factor authentication and granular admin permissions are still pending.
