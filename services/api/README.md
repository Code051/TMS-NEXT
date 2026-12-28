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

GET /health/live checks process liveness. GET /health/ready requires a working database. Authentication and production tunnel control are not exposed in this initial foundation.
