-- Milestone 1: Establish Flyway migration infrastructure.
-- Domain tables (users, accounts, categories, transactions, budgets, savings, etc.)
-- will be created incrementally in subsequent milestones.
CREATE EXTENSION IF NOT EXISTS pgcrypto;

COMMENT ON SCHEMA public IS 'Velora Personal Finance Platform — Flyway-managed schema';
