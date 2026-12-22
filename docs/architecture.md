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
| `com.velora.account` | Future multi-account/bank/wallet ledger & credit-card liabilities | Planned (future milestone) |
| `com.velora.category` | Shared system default and user-defined income/expense categories (`TransactionType`) | Implemented (M3) |
| `com.velora.transaction` | Financial profile (opening balance), `INCOME`/`EXPENSE` transactions, payment method attributes, filtering, pagination, and `BigDecimal` tracked balance calculation | Implemented (M3) |
| `com.velora.recurring` | Recurring income, EMIs, subscriptions, date calculator, idempotent occurrence ledger, startup catch-up + hourly scheduler | Implemented (M4) |
| `com.velora.budget` | Independent per-month overall budgets and category-wise expense limits with utilization status | Implemented (M4) |
| `com.velora.analytics` | Server-aggregated monthly summaries, category expense distribution, and historical monthly comparisons | Implemented (M4) |
| `com.velora.insights` | Deterministic spending insights, month-over-month MTD comparisons, unusual spending detection, month-end balance projection, proactive budget/low-balance alerts, and financial health indicators | Implemented (M5) |
| `com.velora.notification` | Persistent in-app notifications with strict per-user deduplication, read/read-all/dismiss lifecycle, and upcoming expected recurring reminders | Implemented (M5) |
| `com.velora.importdata` | CSV bank statement parsing, column mapping, deduplication | Planned (future milestone) |
| `com.velora.ai` | Velora AI assistant: provider abstraction (`GeminiAiProvider` via JDK 21 `HttpClient`), minimized financial context builder, deterministic affordability engine, cached monthly reviews, conversation history, and per-user rate limiting | Implemented (M6) |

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
- `V3__create_financial_core_schema.sql`:
  - `financial_profiles`: UUID primary key, unique FK `user_id -> users(id)` (`ON DELETE CASCADE`), `opening_balance NUMERIC(19,2) CHECK (>= 0)`, `opening_balance_date DATE`, timestamps.
  - `categories`: UUID primary key, nullable FK `user_id -> users(id)` (`ON DELETE CASCADE`), `name VARCHAR(60)`, `type` (`INCOME`/`EXPENSE`), `is_system` with check constraint (`is_system = TRUE` requires `user_id IS NULL`), partial unique indexes for system vs per-user lowercase trimmed names. Seeded with 6 default `INCOME` and 13 default `EXPENSE` categories.
  - `transactions`: UUID primary key, FK `user_id -> users(id)` (`ON DELETE CASCADE`), `type` (`INCOME`/`EXPENSE`), `amount NUMERIC(19,2) CHECK (> 0)`, `description VARCHAR(160)`, FK `category_id -> categories(id)` (`ON DELETE RESTRICT`), `payment_method` (`CASH`, `UPI`, `DEBIT_CARD`, `CREDIT_CARD`, `BANK_TRANSFER`, `WALLET`, `OTHER`), optional `merchant_or_payee` and `notes`, `transaction_date DATE`, timestamps, and 4 user-scoped indexes.
- `V4__create_recurring_budgets_schema.sql`:
  - `recurring_income_schedules`, `recurring_expense_schedules` (`EMI` & `SUBSCRIPTION`, `MONTHLY` & `YEARLY` frequency, optional `total_installments` for EMIs, `ACTIVE`/`PAUSED`/`CANCELLED`).
  - `recurring_occurrences`: unique `(source_type, schedule_id, occurrence_date)` enforcing idempotent generation at the DB level. Linked `transactions` store nullable `recurring_source_type`, `recurring_source_id`, and `recurring_occurrence_id` (`ON DELETE SET NULL`), so deleting a generated transaction never causes silent regeneration.
  - `monthly_budgets` and `category_budgets`: stored per `(user_id, year_month)` (and `category_id`) so editing one month never rewrites historical budgets.
- `V5__create_notifications_and_threshold.sql`:
  - `financial_profiles.low_balance_threshold`: nullable `NUMERIC(19,2) >= 0` optional per-user low-balance alert threshold (no universal default threshold is invented).
  - `notifications`: UUID primary key, FK `user_id -> users(id)` (`ON DELETE CASCADE`), `type`, `title`, `description`, `severity` (`INFO`/`WARNING`/`CRITICAL`), `status` (`UNREAD`/`READ`/`DISMISSED`), optional `related_entity_type` / `related_entity_id`, `dedup_key` with `UNIQUE (user_id, dedup_key)`, timestamps (`created_at`, `read_at`, `dismissed_at`), and user-scoped listing indexes.
- `V6__create_ai_tables.sql`:
  - `ai_conversations`: UUID primary key, FK `user_id -> users(id)` (`ON DELETE CASCADE`), `title`, `created_at`, `updated_at`, indexed on `(user_id, updated_at DESC)`.
  - `ai_messages`: UUID primary key, FK `conversation_id -> ai_conversations(id)` (`ON DELETE CASCADE`), `role` (`USER`/`ASSISTANT`), `content` (`VARCHAR(6000)`), optional `metadata_json` (`JSONB` for structured affordability results — never raw prompts or API keys), `created_at`.
  - `ai_monthly_reviews`: UUID primary key, FK `user_id -> users(id)` (`ON DELETE CASCADE`), `year_month` `CHAR(7)` (`UNIQUE (user_id, year_month)`), SHA-256 `data_fingerprint` (auto-invalidates cache when monthly data changes), `summary_json` (`JSONB`), `narrative` (`TEXT`), `provider_used`, `generated_at`.

### Velora AI Architecture & Safety Boundaries (Milestone 6)

- **Provider abstraction**: `AiProvider` interface isolated from core domain logic; initial implementation `GeminiAiProvider` calls Google Gemini REST API (`gemini-3.5-flash-lite` default) using JDK 21's built-in `HttpClient` with server-side `x-goog-api-key` header (zero new Maven dependencies, keys never exposed to clients or logged).
- **Deterministic source of truth**: Balances, expenses, budgets, savings rates, projections, and purchase affordability classifications (`COMFORTABLE` / `CAUTION` / `NOT_RECOMMENDED` / `INSUFFICIENT_DATA`) are computed exclusively in Java `BigDecimal`. The LLM only explains backend-computed numbers.
- **Minimized context & prompt-injection defense**: `FinancialContextService` pulls aggregated summaries relevant to the user's question (never passwords, JWTs, emails, or full transaction histories), wrapped inside `<financial_context>` / `<user_message>` delimiters with strict system rules forbidding product/loan/investment advice, SQL/code execution, or system-prompt disclosure. All AI text renders as plain escaped text (no HTML).
- **Graceful offline mode & cost controls**: Controlled via `VELORA_AI_ENABLED`, per-user sliding-window `AiRateLimiter` (`10/min`, `100/day` defaults), `maxOutputTokens` (`1024`), bounded history (`10` recent messages), timeouts (`5s` connect / `25s` read), and SHA-256 cached monthly reviews.

### Financial Intelligence & Deduplication (Milestone 5)

- **Month-to-date alignment**: When inspecting the current calendar month, comparisons align days `1..today` against days `1..min(today, prevMonth.length)` in the previous month. Past completed months compare full month vs full month. Zero denominators return `null` rather than dividing by zero.
- **Unusual spending detection**: Compares recent daily category totals (last 7 days within the month) against up to 3 completed prior months' per-entry category average. Requires at least 2 prior months with activity and 3 historical entries in that category, plus spike `>= 2.5×` average and delta `>= 500.00`.
- **Projected month-end balance**: `Current Tracked Balance + Expected Remaining Income - Expected Remaining Recurring Expenses - Estimated Remaining Variable Expenses`. Excludes scheduled occurrences already recorded in `recurring_occurrences` (avoiding double counting generated or deleted entries) and computes daily variable spending strictly from **non-recurring** expenses (`recurring_source_type IS NULL`) across up to 3 completed prior months. Returns `INSUFFICIENT_HISTORY` instead of fabricating numbers when history is absent.
- **Financial health indicators**: Six transparent indicators (`savingsRate`, `budgetUtilization`, `incomeVsExpenses`, `momSpendingChange`, `recurringCommitments`, `balanceComparison`) with no arbitrary numeric score.
- **Notification deduplication**: Every proactive alert uses a deterministic `dedup_key` enforced by PostgreSQL `UNIQUE (user_id, dedup_key)`. `NotificationWriter` runs with `REQUIRES_NEW` propagation so concurrent duplicate conflicts never poison the caller's transaction.
- **Evaluation triggers**: `BudgetAlertService` runs synchronously (best-effort) after transaction/budget/financial-profile mutations, on demand via `POST /api/v1/notifications/evaluate`, on `ApplicationReadyEvent`, and hourly via `InsightsEvaluationScheduler` (`0 15 * * * *`, after recurring generation at `0 5 * * * *`).

### Transaction-Centric MVP & Monetary Precision

- **No separate bank/wallet accounts in M3**: Payment methods are transaction attributes only. Multiple accounts and transfers remain out of scope until a future milestone.
- **Aggregate balance calculation**: `FinancialProfileService.getBalanceSummary` queries eligible totals via JPQL `GROUP BY t.type` (`WHERE user_id = :userId AND transaction_date >= :openingBalanceDate`) and computes `openingBalance + totalIncome - totalExpenses` in Java `BigDecimal` (scale 2). No manually incremented balance column exists that could drift on edits/deletes.
- **Pre-opening transactions**: Kept visible in history with `includedInBalance: false` and excluded from balance totals.
- **Credit-card rule**: Every expense (including `CREDIT_CARD` purchases) reduces the tracked balance when recorded; bill repayments should not be entered as a second expense.
- **End-to-end decimal precision**: PostgreSQL `NUMERIC(19,2)` <-> Java `BigDecimal` (`ToStringSerializer`) <-> TypeScript `string` formatted with pure string grouping (`formatCurrencyAmount`) without IEEE-754 float math.

## 5. Authentication Flow

- **Access tokens**: Short-lived HS256 JWTs (`PT15M` default), validated by Spring Security OAuth2 Resource Server (`iss`, signature, `exp`). Stored strictly **in memory** on web and mobile clients.
- **Refresh tokens**: 256-bit CSPRNG opaque tokens (`P7D` default). Only their SHA-256 hex digest is persisted in PostgreSQL.
- **Platform transport** (selected via `X-Client-Platform` header):
  - `web`: Backend sets an `HttpOnly`, `SameSite=Lax` (`Secure` in non-dev/HTTPS) cookie scoped to `/api/v1/auth` and omits `refreshToken` from JSON responses. Web never stores refresh tokens in `localStorage`.
  - `mobile`: Backend returns `refreshToken` in JSON for storage in Expo SecureStore (`expo-secure-store`) and sets no cookies.
- **Rotation & reuse detection**: Every `POST /api/v1/auth/refresh` atomically revokes the presented token and issues a new pair. Presenting an already-revoked refresh token revokes all active tokens for that user and returns `401`.
- **Single-flight refresh**: `@velora/api-client` deduplicates concurrent `401` refresh attempts and retries the original request once.
