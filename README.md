# Velora — Personal Finance Management Platform

Velora is a cross-platform personal finance management platform spanning Web, Android, and iOS clients backed by a Java 21 + Spring Boot 3.3 modular monolith and PostgreSQL.

> **Current Status:** Milestone 4 (Budget Management, Recurring Transactions & Spending Analytics) — Flyway `V4` schema, idempotent recurring income/EMI/subscription generation with duplicate prevention, monthly & category-wise budgets preserving historical records, server-aggregated spending analytics & charts across web and mobile, and automated tests.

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
- `V3__create_financial_core_schema.sql` — creates `financial_profiles` (`opening_balance NUMERIC(19,2)`, `opening_balance_date`), `categories` (shared defaults with `user_id IS NULL` + user custom categories), and `transactions` (`INCOME`/`EXPENSE`, `amount NUMERIC(19,2) > 0`, `payment_method`, `category_id` FK `ON DELETE RESTRICT`), and seeds 6 default income and 13 default expense categories.
- `V4__create_recurring_budgets_schema.sql` — creates `recurring_income_schedules`, `recurring_expense_schedules` (`EMI` & `SUBSCRIPTION`, `MONTHLY` & `YEARLY`), `recurring_occurrences` (unique `(source_type, schedule_id, occurrence_date)` for idempotency), `monthly_budgets`, and `category_budgets`, and adds recurring provenance columns to `transactions`.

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

### Financial Model & Core Endpoints (Milestone 3)

Velora uses a **transaction-centric MVP model** rather than separate bank/wallet ledgers:
- **Opening balance & effective date**: Set once when starting (`financial_profiles`). Opening balance is a starting baseline, **not** income.
- **Payment methods vs accounts**: `CASH`, `UPI`, `DEBIT_CARD`, `CREDIT_CARD`, `BANK_TRANSFER`, `WALLET`, and `OTHER` are transaction attributes only — selecting one does not create a separate bank account or wallet.
- **Tracked balance formula** (computed server-side in Java `BigDecimal` / PostgreSQL `NUMERIC(19,2)`):
  `Opening Balance + Income Transactions - Expense Transactions` (only transactions with `transaction_date >= opening_balance_date`). Pre-opening-balance transactions stay in history with `includedInBalance: false`.
- **Credit-card MVP rule**: Credit-card purchases count as `EXPENSE` immediately when recorded. Do not record later credit-card bill repayments as another expense (to avoid double counting). The displayed tracked balance is an **estimated tracking figure**, not a live bank or cash balance.

| Method | Endpoint | Auth | Purpose |
| --- | --- | --- | --- |
| `POST` | `/api/v1/financial-profile` | Bearer JWT | Initialize `openingBalance` and `openingBalanceDate` |
| `GET` | `/api/v1/financial-profile` | Bearer JWT | Retrieve opening balance profile (`404` if unconfigured) |
| `PATCH` | `/api/v1/financial-profile` | Bearer JWT | Update `openingBalance` and/or `openingBalanceDate` |
| `GET` | `/api/v1/financial-profile/balance` | Bearer JWT | Get server-calculated balance summary and disclaimer |
| `GET` | `/api/v1/categories` | Bearer JWT | List shared defaults + user custom categories (`?type=INCOME|EXPENSE`) |
| `POST` | `/api/v1/categories` | Bearer JWT | Create a custom category for the authenticated user |
| `PATCH` | `/api/v1/categories/{id}` | Bearer JWT | Rename a custom category (defaults return `403`) |
| `DELETE` | `/api/v1/categories/{id}` | Bearer JWT | Delete an unused custom category (`409` if referenced) |
| `POST` | `/api/v1/transactions` | Bearer JWT | Create an `INCOME` or `EXPENSE` transaction |
| `GET` | `/api/v1/transactions` | Bearer JWT | Paginated/filtered history (`type`, `categoryId`, `paymentMethod`, `fromDate`, `toDate`, `page`, `size`, `sortBy`, `sortDir`) |
| `GET` | `/api/v1/transactions/{id}` | Bearer JWT | Retrieve one transaction owned by the authenticated user |
| `PATCH` | `/api/v1/transactions/{id}` | Bearer JWT | Update a transaction and validate category/type match |
| `DELETE` | `/api/v1/transactions/{id}` | Bearer JWT | Delete a transaction owned by the authenticated user |

### Recurring Schedules, Budgets & Analytics (Milestone 4)

- **Recurring schedules represent expected entries only** (no bank sync). Generated transactions are stored in `transactions` and participate in the same `Opening Balance + Income - Expenses` formula (never double-counted).
- **Duplicate prevention**: `recurring_occurrences` has a database-level `UNIQUE (source_type, schedule_id, occurrence_date)` constraint. Deleting a generated transaction sets `generated_transaction_id = NULL` while preserving the occurrence row so the same occurrence is never silently regenerated.
- **Month-end & leap-year handling**: Day `31` clamps to the last valid day of shorter months (e.g. Feb `28`/`29`, Apr `30`), evaluated in the user's configured timezone (default `Asia/Kolkata`).
- **Budget history policy**: Each `year_month` stores its own row in `monthly_budgets` and `category_budgets`. Updating one month never alters past or future months.

| Method | Endpoint | Auth | Purpose |
| --- | --- | --- | --- |
| `POST/GET` | `/api/v1/recurring/income` | Bearer JWT | Create or list recurring income schedules |
| `GET/PATCH` | `/api/v1/recurring/income/{id}` | Bearer JWT | Retrieve or update recurring income (future occurrences only) |
| `POST` | `/api/v1/recurring/income/{id}/{pause\|resume\|cancel}` | Bearer JWT | Change schedule status |
| `POST/GET` | `/api/v1/recurring/expenses` | Bearer JWT | Create or list EMI / subscription schedules (`?kind=EMI\|SUBSCRIPTION`) |
| `GET/PATCH` | `/api/v1/recurring/expenses/{id}` | Bearer JWT | Retrieve or update EMI / subscription schedule |
| `POST` | `/api/v1/recurring/expenses/{id}/{pause\|resume\|cancel}` | Bearer JWT | Change schedule status |
| `GET` | `/api/v1/recurring/upcoming?days=30` | Bearer JWT | Upcoming expected income and expenses |
| `POST` | `/api/v1/recurring/process-due` | Bearer JWT | Idempotently catch up due schedules for the authenticated user |
| `PUT/GET` | `/api/v1/budgets/monthly` | Bearer JWT | Set/update/disable or fetch monthly budget progress (`?yearMonth=YYYY-MM`) |
| `GET` | `/api/v1/budgets/monthly/history?months=6` | Bearer JWT | Historical configured monthly budgets vs actual spending |
| `PUT/GET` | `/api/v1/budgets/categories` | Bearer JWT | Set/update or list category-wise budgets for a month |
| `DELETE` | `/api/v1/budgets/categories/{id}` | Bearer JWT | Delete a category budget |
| `GET` | `/api/v1/analytics/monthly-summary` | Bearer JWT | Monthly income, expenses, net savings, and budget progress |
| `GET` | `/api/v1/analytics/category-spending` | Bearer JWT | Expense distribution by category sorted descending |
| `GET` | `/api/v1/analytics/monthly-comparison` | Bearer JWT | Historical monthly income vs expenses comparison |

## 5. Run Web Application

```powershell
npm run dev:web
```

Runs at `http://localhost:5173` (`/login`, `/register`, protected `/`, `/transactions`, `/budgets`, `/recurring`, `/analytics`, `/categories`, `/profile`). Access tokens live strictly in memory; refresh tokens use `HttpOnly` cookies (`credentials: "include"`).

## 6. Run Mobile Application (Expo)

```powershell
npm run dev:mobile
```

Uses Expo Router (`(auth)/login`, `(auth)/register`, `(app)/index`, `(app)/transactions`, `(app)/transactions/new`, `(app)/transactions/[id]`, `(app)/budgets`, `(app)/recurring`, `(app)/analytics`, `(app)/categories`, `(app)/profile`). Refresh tokens are stored via `expo-secure-store` on iOS/Android.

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
