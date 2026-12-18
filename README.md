# Velora — Personal Finance Management Platform

Velora is a cross-platform personal finance management platform spanning Web, Android, and iOS clients backed by a Java 21 + Spring Boot 3.3 modular monolith and PostgreSQL.

> **Current Status:** Milestone 2 (Database Schema and Authentication) — Flyway `V2` user/auth schema, Spring Security JWT + rotating refresh token authentication, user profile & preferences endpoints, Web and Mobile auth screens, shared validation/client contracts, and automated tests.

## Monorepo Structure

```text
velora/
├── apps/
│   ├── web/              # React + TypeScript + Vite + Tailwind CSS + TanStack Query + Vitest
│   └── mobile/           # React Native + Expo + Expo Router + NativeWind + SecureStore
├── backend/              # Independent Java 21 + Spring Boot 3.3.x Maven modular monolith
├── packages/
│   ├── shared-types/     # Shared API, auth, and user TypeScript interfaces
│   ├── validation/       # Zod runtime & form validation schemas
│   ├── api-client/       # Platform-agnostic typed REST client with single-flight refresh
│   └── shared-utils/     # Shared formatting utilities, currency/timezone lists, design tokens
├── infrastructure/
│   └── docker/           # Database bootstrap scripts & container notes
├── docs/                 # Architectural specs, DB schema, and module boundaries
├── .env.example          # Environment variable template (never commit .env)
├── docker-compose.yml    # Local PostgreSQL service
└── package.json          # npm workspace configuration & scripts
```

See [docs/architecture.md](docs/architecture.md) for modular monolith package boundaries, schema tables, and authentication flow details.

## Prerequisites

- **Node.js** `>= 20.18.0` and **npm** `>= 10.0.0`
- **Java Development Kit (JDK) 21** (`JAVA_HOME` configured to point to JDK 21)
- **Apache Maven** `3.9+`
- **Docker** and **Docker Compose**
- **Git**

## 1. Environment Setup

Create your local environment file from the template at the repository root:

```powershell
Copy-Item .env.example .env
```

Generate a strong JWT secret (at least 32 bytes / 256 bits) and set `VELORA_JWT_SECRET` in `.env`:

```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

Required backend environment variables:
- `POSTGRES_HOST`, `POSTGRES_PORT` (`5433` default), `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`
- `SPRING_DATASOURCE_URL`, `SPRING_DATASOURCE_USERNAME`, `SPRING_DATASOURCE_PASSWORD`
- `SERVER_PORT` (`8085` default — avoids conflicting with common services on `8080` and Expo Metro on `8081`)
- `SPRING_PROFILES_ACTIVE` (`dev` for local development)
- `VELORA_CORS_ALLOWED_ORIGINS` (explicit allowed origins for credentialed web cookies)
- `VELORA_JWT_SECRET` (required, >= 32 bytes)
- `VELORA_JWT_ISSUER` (`velora-api`)
- `VELORA_JWT_ACCESS_EXPIRATION` (`PT15M` — 15 minutes)
- `VELORA_JWT_REFRESH_EXPIRATION` (`P7D` — 7 days)
- `VELORA_REFRESH_COOKIE_NAME` (`velora_refresh_token`), `VELORA_REFRESH_COOKIE_SECURE` (`false` for local HTTP dev, `true` in production HTTPS), `VELORA_REFRESH_COOKIE_SAME_SITE` (`Lax`)

## 2. Install Workspace Dependencies

```powershell
npm install
npm run build:packages
```

## 3. Database & Flyway Migrations

Start PostgreSQL via Docker Compose (mapped to host port `5433` -> container `5432`):

```powershell
npm run db:up
docker compose ps
```

Flyway migrations run automatically on backend startup from `backend/src/main/resources/db/migration/`:
- `V1__init_migration_infrastructure.sql` — enables `pgcrypto` and initializes migration infrastructure.
- `V2__create_users_and_auth_schema.sql` — creates `users`, `user_preferences`, and `refresh_tokens` with UUID keys, normalized lowercase unique email constraints, foreign keys (`ON DELETE CASCADE`), and token lookup indexes.

> If you change `POSTGRES_PASSWORD` in `.env` after an earlier run, recreate the volume (`docker compose down -v` then `docker compose up -d postgres`) or update the password in PostgreSQL via `ALTER USER`.

## 4. Run Backend

Ensure `JAVA_HOME` targets JDK 21, then run:

```powershell
npm run dev:backend
```

Endpoints:
- Health API: `http://localhost:8085/api/v1/health`
- Actuator health: `http://localhost:8085/actuator/health`
- OpenAPI / Swagger UI: `http://localhost:8085/swagger-ui.html`

### Authentication & User Endpoints

Send `X-Client-Platform: web` (cookie mode; refresh token stored in `HttpOnly` cookie and omitted from JSON) or `X-Client-Platform: mobile` (returns `refreshToken` in JSON for Expo SecureStore).

| Method | Endpoint | Auth | Purpose |
| --- | --- | --- | --- |
| `POST` | `/api/v1/auth/register` | Public | Register user + default preferences (`INR`, `Asia/Kolkata`) |
| `POST` | `/api/v1/auth/login` | Public | Authenticate with email/password |
| `POST` | `/api/v1/auth/refresh` | Refresh cookie/body | Rotate refresh token and issue new access JWT |
| `POST` | `/api/v1/auth/logout` | Optional cookie/body | Revoke refresh token and clear cookie |
| `GET` | `/api/v1/users/me` | Bearer JWT | Get current authenticated user's profile & preferences |
| `PATCH` | `/api/v1/users/me` | Bearer JWT | Update `fullName`, `preferredCurrency`, and/or `timezone` |

## 5. Run Web Application

```powershell
npm run dev:web
```

Runs at `http://localhost:5173` (`/login`, `/register`, protected `/`, protected `/profile`). Access tokens live strictly in memory; refresh tokens use `HttpOnly` cookies (`credentials: "include"`).

## 6. Run Mobile Application (Expo)

```powershell
npm run dev:mobile
```

Uses Expo Router (`(auth)/login`, `(auth)/register`, `(app)/index`, `(app)/profile`). Refresh tokens are stored via `expo-secure-store` on iOS/Android.

> Android emulator reaches host localhost via `http://10.0.2.2:8085` (automatic fallback when `EXPO_PUBLIC_API_BASE_URL` is unset). Physical devices require your host machine's LAN IP.

## 7. Testing & Verification

```powershell
# Shared packages + TypeScript checks across web and mobile
npm run typecheck

# Web unit/component tests (Vitest + React Testing Library)
npm run test:web

# Web production build
npm run build:web

# Backend unit & WebMvc tests + Maven packaging
npm run build:backend
```

To smoke-test the auth flow manually against `http://localhost:8085`:
1. `POST /api/v1/auth/register` with `{ "fullName": "Test User", "email": "user@example.com", "password": "StrongPassword123" }` (with `-H "X-Client-Platform: web"` or `"mobile"`).
2. `GET /api/v1/users/me` with `Authorization: Bearer <accessToken>`.
3. `PATCH /api/v1/users/me` with `{ "preferredCurrency": "USD", "timezone": "UTC" }`.
4. `POST /api/v1/auth/refresh` to rotate tokens; verify reusing the previous refresh token returns `401`.
5. `POST /api/v1/auth/logout` to revoke the session.
