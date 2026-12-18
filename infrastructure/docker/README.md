# Docker Infrastructure

Local development infrastructure for Velora is orchestrated through the root `docker-compose.yml`.

## Services

- **postgres** (`postgres:16-alpine`): Primary relational database mapped to host port `${POSTGRES_PORT:-5433}` (container port `5432`) using persistent named volume `velora_postgres_data`.
  - Initialization script `postgres/init.sql` enables `pgcrypto` on fresh database bootstrap.
  - All schema tables and evolutions are owned by Flyway in `backend/src/main/resources/db/migration`.
