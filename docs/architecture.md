# Velora Architecture Overview

Velora is a cross-platform personal finance management platform built with a single modular monolith backend, shared TypeScript contracts, and dedicated Web, Android, and iOS clients.

## 1. Monorepo Layout

- `apps/web` (`@velora/web`): React + TypeScript + Vite web application using Tailwind CSS, React Router, and TanStack Query.
- `apps/mobile` (`@velora/mobile`): React Native + Expo + TypeScript application using Expo Router, NativeWind, TanStack Query, and Expo SecureStore.
- `backend`: Independent Java 21 + Spring Boot 3.3.x Maven modular monolith connected to PostgreSQL.
- `packages/shared-types` (`@velora/shared-types`): Shared API response, error, and domain contract types.
- `packages/validation` (`@velora/validation`): Zod runtime validation schemas matching backend contracts.
- `packages/api-client` (`@velora/api-client`): Platform-agnostic typed REST client using standard `fetch`.
- `packages/shared-utils` (`@velora/shared-utils`): Shared formatting utilities and brand/theme design tokens.
- `infrastructure/docker`: Container and database bootstrap configurations.

## 2. Backend Modular Monolith Boundaries (`com.velora.*`)

All backend code lives inside a single deployable Spring Boot service under strict package boundaries. Modules communicate through well-defined service interfaces and never bypass another module's repository layer directly.

| Module Package | Responsibility | Milestone Status |
| --- | --- | --- |
| `com.velora.common` | Shared API envelopes (`ApiResponse`, `ApiError`), global exception handling, security/CORS config, OpenAPI config, and system health checks | Implemented (M1/M2) |
| `com.velora.auth` | Registration, login, JWT access tokens, rotating hashed refresh tokens, reuse detection, logout revocation | Implemented (M2) |
| `com.velora.user` | User profile, preferences (`preferred_currency`, `timezone`), account status enforcement | Implemented (M2) |
| `com.velora.account` | Bank, cash, credit, and investment account management and balances | Planned (M3) |
| `com.velora.category` | System and user-defined income/expense categories | Planned (M3) |
| `com.velora.transaction` | Expense/income/transfer ledger, filtering, tagging, ownership checks | Planned (M3) |
| `com.velora.income` | Recurring salary schedules and income stream tracking | Planned (M4) |
| `com.velora.budget` | Category/monthly budgets and threshold evaluation | Planned (M4) |
| `com.velora.savings` | Savings goals, target timelines, and contribution tracking | Planned (M4) |
| `com.velora.analytics` | Cash-flow summaries, spending breakdowns, trend aggregations | Planned (M5) |
| `com.velora.importdata` | CSV bank statement parsing, column mapping, deduplication | Planned (M5) |
| `com.velora.notification` | Overspending alerts, budget warnings, delivery preferences | Planned (M5) |
| `com.velora.ai` | AI-assisted insights, anomaly summaries, financial Q&A | Planned (M6) |

### Internal Layering per Module

Every domain module follows clean internal layering:
- `controller` (or `web`): REST endpoints, request/response DTO mapping, `@Valid` boundary validation.
- `service`: Business rules, `BigDecimal` financial arithmetic, transactional boundaries, ownership enforcement.
- `repository`: Spring Data JPA interfaces scoped strictly to that module's entities.
- `entity` (or `domain`): JPA entities mapped to Flyway-managed tables.
- `dto`: Immutable request/response records cleanly decoupled from persistence entities.

## 3. Core Engineering Invariants

1. **No direct database access from clients**: Web and mobile clients communicate exclusively via REST over HTTPS/HTTP with the backend API.
2. **Authoritative server-side financial logic**: Balance updates, budget thresholds, and aggregations are computed on the backend using `BigDecimal`.
3. **Flyway-owned schema**: `spring.jpa.hibernate.ddl-auto=validate` ensures Hibernate validates mappings against Flyway migrations without mutating schema automatically.
4. **Strict data ownership**: Every financial entity belongs to an authenticated user and is enforced on every query and mutation (starting in Milestone 2).
5. **Externalized configuration**: Secrets and connection credentials live strictly in environment variables / `.env` (never committed to Git).

## 4. Database Schema (Flyway Migrations)

- `V1__init_migration_infrastructure.sql`: Enables `pgcrypto` and initializes migration infrastructure.
- `V2__create_users_and_auth_schema.sql`:
  - `users`: UUID primary key, `full_name`, lowercase unique `email`, BCrypt `password_hash`, `account_status`, `created_at`, `updated_at`.
  - `user_preferences`: UUID primary key, unique FK `user_id -> users(id)` (`ON DELETE CASCADE`), `preferred_currency` (default `INR`), `timezone` (default `Asia/Kolkata`), timestamps.
  - `refresh_tokens`: UUID primary key, FK `user_id -> users(id)` (`ON DELETE CASCADE`), unique SHA-256 `token_hash` (64 hex chars), `expires_at`, `revoked_at`, `created_at`, indexed on `user_id`, `expires_at`, and active `(user_id, expires_at)`.

## 5. Authentication Flow

- **Access tokens**: Short-lived HS256 JWTs (`PT15M` default), validated by Spring Security OAuth2 Resource Server (`iss`, signature, `exp`). Stored strictly **in memory** on web and mobile clients.
- **Refresh tokens**: 256-bit CSPRNG opaque tokens (`P7D` default). Only their SHA-256 hex digest is persisted in PostgreSQL.
- **Platform transport** (selected via `X-Client-Platform` header):
  - `web`: Backend sets an `HttpOnly`, `SameSite=Lax` (`Secure` in non-dev/HTTPS) cookie scoped to `/api/v1/auth` and omits `refreshToken` from JSON responses. Web never stores refresh tokens in `localStorage`.
  - `mobile`: Backend returns `refreshToken` in JSON for storage in Expo SecureStore (`expo-secure-store`) and sets no cookies.
- **Rotation & reuse detection**: Every `POST /api/v1/auth/refresh` atomically revokes the presented token and issues a new pair. Presenting an already-revoked refresh token revokes all active tokens for that user and returns `401`.
- **Single-flight refresh**: `@velora/api-client` deduplicates concurrent `401` refresh attempts and retries the original request once.
