-- Milestone 4: Recurring income, recurring expenses (EMI & subscriptions),
-- idempotent occurrence tracking, monthly budgets, and category-wise budgets.
-- All monetary amounts use NUMERIC(19, 2) for exact decimal precision.

CREATE TABLE recurring_income_schedules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    name VARCHAR(120) NOT NULL,
    expected_amount NUMERIC(19, 2) NOT NULL,
    category_id UUID NOT NULL,
    expected_day_of_month INT NOT NULL,
    payment_method VARCHAR(32) NOT NULL DEFAULT 'BANK_TRANSFER',
    start_date DATE NOT NULL,
    end_date DATE,
    status VARCHAR(16) NOT NULL DEFAULT 'ACTIVE',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT fk_rec_inc_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT fk_rec_inc_category FOREIGN KEY (category_id) REFERENCES categories (id) ON DELETE RESTRICT,
    CONSTRAINT chk_rec_inc_name_not_blank CHECK (LENGTH(BTRIM(name)) > 0),
    CONSTRAINT chk_rec_inc_amount_positive CHECK (expected_amount > 0),
    CONSTRAINT chk_rec_inc_day_valid CHECK (expected_day_of_month BETWEEN 1 AND 31),
    CONSTRAINT chk_rec_inc_payment_method CHECK (
        payment_method IN ('CASH', 'UPI', 'DEBIT_CARD', 'CREDIT_CARD', 'BANK_TRANSFER', 'WALLET', 'OTHER')
    ),
    CONSTRAINT chk_rec_inc_dates CHECK (end_date IS NULL OR end_date >= start_date),
    CONSTRAINT chk_rec_inc_status CHECK (status IN ('ACTIVE', 'PAUSED', 'CANCELLED'))
);

CREATE INDEX idx_rec_inc_user_status ON recurring_income_schedules (user_id, status);
CREATE INDEX idx_rec_inc_status_start ON recurring_income_schedules (status, start_date);

CREATE TABLE recurring_expense_schedules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    kind VARCHAR(16) NOT NULL,
    name VARCHAR(120) NOT NULL,
    merchant_or_lender VARCHAR(120),
    amount NUMERIC(19, 2) NOT NULL,
    category_id UUID NOT NULL,
    frequency VARCHAR(16) NOT NULL DEFAULT 'MONTHLY',
    expected_day_of_month INT NOT NULL,
    billing_month INT,
    payment_method VARCHAR(32) NOT NULL DEFAULT 'UPI',
    start_date DATE NOT NULL,
    end_date DATE,
    total_installments INT,
    status VARCHAR(16) NOT NULL DEFAULT 'ACTIVE',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT fk_rec_exp_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT fk_rec_exp_category FOREIGN KEY (category_id) REFERENCES categories (id) ON DELETE RESTRICT,
    CONSTRAINT chk_rec_exp_kind CHECK (kind IN ('EMI', 'SUBSCRIPTION')),
    CONSTRAINT chk_rec_exp_name_not_blank CHECK (LENGTH(BTRIM(name)) > 0),
    CONSTRAINT chk_rec_exp_amount_positive CHECK (amount > 0),
    CONSTRAINT chk_rec_exp_frequency CHECK (frequency IN ('MONTHLY', 'YEARLY')),
    CONSTRAINT chk_rec_exp_day_valid CHECK (expected_day_of_month BETWEEN 1 AND 31),
    CONSTRAINT chk_rec_exp_billing_month CHECK (
        (frequency = 'YEARLY' AND billing_month BETWEEN 1 AND 12)
        OR (frequency = 'MONTHLY' AND billing_month IS NULL)
    ),
    CONSTRAINT chk_rec_exp_kind_rules CHECK (
        (kind = 'EMI' AND frequency = 'MONTHLY')
        OR (kind = 'SUBSCRIPTION' AND total_installments IS NULL)
    ),
    CONSTRAINT chk_rec_exp_installments CHECK (total_installments IS NULL OR total_installments > 0),
    CONSTRAINT chk_rec_exp_payment_method CHECK (
        payment_method IN ('CASH', 'UPI', 'DEBIT_CARD', 'CREDIT_CARD', 'BANK_TRANSFER', 'WALLET', 'OTHER')
    ),
    CONSTRAINT chk_rec_exp_dates CHECK (end_date IS NULL OR end_date >= start_date),
    CONSTRAINT chk_rec_exp_status CHECK (status IN ('ACTIVE', 'PAUSED', 'CANCELLED'))
);

CREATE INDEX idx_rec_exp_user_kind_status ON recurring_expense_schedules (user_id, kind, status);
CREATE INDEX idx_rec_exp_status_start ON recurring_expense_schedules (status, start_date);

-- Occurrence ledger enforces idempotent generation at the database level.
-- Deleting a generated transaction sets generated_transaction_id to NULL while keeping
-- this row intact so the same occurrence is NEVER silently regenerated.
CREATE TABLE recurring_occurrences (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    source_type VARCHAR(24) NOT NULL,
    schedule_id UUID NOT NULL,
    occurrence_date DATE NOT NULL,
    generated_transaction_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT fk_rec_occ_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT fk_rec_occ_transaction FOREIGN KEY (generated_transaction_id) REFERENCES transactions (id) ON DELETE SET NULL,
    CONSTRAINT chk_rec_occ_source_type CHECK (source_type IN ('INCOME', 'EMI', 'SUBSCRIPTION')),
    CONSTRAINT uq_recurring_occurrence UNIQUE (source_type, schedule_id, occurrence_date)
);

CREATE INDEX idx_rec_occ_schedule ON recurring_occurrences (source_type, schedule_id);
CREATE INDEX idx_rec_occ_user_date ON recurring_occurrences (user_id, occurrence_date DESC);

-- Extend existing transactions table with nullable recurring provenance columns
ALTER TABLE transactions
    ADD COLUMN recurring_source_type VARCHAR(24),
    ADD COLUMN recurring_source_id UUID,
    ADD COLUMN recurring_occurrence_id UUID;

ALTER TABLE transactions
    ADD CONSTRAINT fk_transactions_recurring_occurrence
        FOREIGN KEY (recurring_occurrence_id) REFERENCES recurring_occurrences (id) ON DELETE SET NULL,
    ADD CONSTRAINT chk_transactions_recurring_source_type
        CHECK (recurring_source_type IS NULL OR recurring_source_type IN ('INCOME', 'EMI', 'SUBSCRIPTION')),
    ADD CONSTRAINT chk_transactions_recurring_consistency
        CHECK (
            (recurring_source_type IS NULL AND recurring_source_id IS NULL AND recurring_occurrence_id IS NULL)
            OR (recurring_source_type IS NOT NULL AND recurring_source_id IS NOT NULL)
        );

CREATE INDEX idx_transactions_recurring_source
    ON transactions (user_id, recurring_source_id)
    WHERE recurring_source_id IS NOT NULL;

CREATE UNIQUE INDEX uq_transactions_recurring_occurrence
    ON transactions (recurring_occurrence_id)
    WHERE recurring_occurrence_id IS NOT NULL;

-- Monthly overall budgets (each year_month is stored independently to preserve history)
CREATE TABLE monthly_budgets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    year_month CHAR(7) NOT NULL,
    budget_amount NUMERIC(19, 2) NOT NULL,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT fk_monthly_budgets_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT uq_monthly_budgets_user_month UNIQUE (user_id, year_month),
    CONSTRAINT chk_monthly_budgets_month_format CHECK (year_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
    CONSTRAINT chk_monthly_budgets_amount_non_negative CHECK (budget_amount >= 0)
);

CREATE INDEX idx_monthly_budgets_user_month ON monthly_budgets (user_id, year_month DESC);

-- Category-wise monthly expense budgets
CREATE TABLE category_budgets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    year_month CHAR(7) NOT NULL,
    category_id UUID NOT NULL,
    budget_amount NUMERIC(19, 2) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT fk_cat_budgets_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT fk_cat_budgets_category FOREIGN KEY (category_id) REFERENCES categories (id) ON DELETE RESTRICT,
    CONSTRAINT uq_cat_budgets_user_month_cat UNIQUE (user_id, year_month, category_id),
    CONSTRAINT chk_cat_budgets_month_format CHECK (year_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
    CONSTRAINT chk_cat_budgets_amount_positive CHECK (budget_amount > 0)
);

CREATE INDEX idx_cat_budgets_user_month ON category_budgets (user_id, year_month DESC);
