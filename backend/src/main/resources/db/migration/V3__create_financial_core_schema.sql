-- Milestone 3: Transaction-centric financial core schema.
-- Models: financial_profiles (opening balance), categories (shared system defaults + user custom),
-- and transactions (INCOME / EXPENSE with payment_method attribute — no multi-account ledger yet).
-- All monetary amounts use NUMERIC(19, 2) for exact decimal precision.

CREATE TABLE financial_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    opening_balance NUMERIC(19, 2) NOT NULL DEFAULT 0.00,
    opening_balance_date DATE NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT fk_financial_profiles_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT uq_financial_profiles_user_id UNIQUE (user_id),
    CONSTRAINT chk_financial_profiles_opening_balance_non_negative CHECK (opening_balance >= 0)
);

CREATE TABLE categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID,
    name VARCHAR(60) NOT NULL,
    type VARCHAR(16) NOT NULL,
    is_system BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT fk_categories_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT chk_categories_name_not_blank CHECK (LENGTH(BTRIM(name)) > 0),
    CONSTRAINT chk_categories_type CHECK (type IN ('INCOME', 'EXPENSE')),
    CONSTRAINT chk_categories_system_owner CHECK (
        (is_system = TRUE AND user_id IS NULL) OR (is_system = FALSE AND user_id IS NOT NULL)
    )
);

CREATE UNIQUE INDEX uq_categories_system_name_type
    ON categories (type, LOWER(BTRIM(name)))
    WHERE user_id IS NULL;

CREATE UNIQUE INDEX uq_categories_user_name_type
    ON categories (user_id, type, LOWER(BTRIM(name)))
    WHERE user_id IS NOT NULL;

CREATE INDEX idx_categories_user_type ON categories (user_id, type);

CREATE TABLE transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    type VARCHAR(16) NOT NULL,
    amount NUMERIC(19, 2) NOT NULL,
    description VARCHAR(160) NOT NULL,
    category_id UUID NOT NULL,
    payment_method VARCHAR(32) NOT NULL,
    merchant_or_payee VARCHAR(120),
    transaction_date DATE NOT NULL,
    notes VARCHAR(500),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT fk_transactions_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT fk_transactions_category FOREIGN KEY (category_id) REFERENCES categories (id) ON DELETE RESTRICT,
    CONSTRAINT chk_transactions_type CHECK (type IN ('INCOME', 'EXPENSE')),
    CONSTRAINT chk_transactions_amount_positive CHECK (amount > 0),
    CONSTRAINT chk_transactions_description_not_blank CHECK (LENGTH(BTRIM(description)) > 0),
    CONSTRAINT chk_transactions_payment_method CHECK (
        payment_method IN ('CASH', 'UPI', 'DEBIT_CARD', 'CREDIT_CARD', 'BANK_TRANSFER', 'WALLET', 'OTHER')
    )
);

CREATE INDEX idx_transactions_user_date
    ON transactions (user_id, transaction_date DESC, created_at DESC);

CREATE INDEX idx_transactions_user_type_date
    ON transactions (user_id, type, transaction_date DESC);

CREATE INDEX idx_transactions_user_category
    ON transactions (user_id, category_id);

CREATE INDEX idx_transactions_user_payment_method
    ON transactions (user_id, payment_method);

-- Seed shared system default income categories (user_id IS NULL, is_system = TRUE)
INSERT INTO categories (id, user_id, name, type, is_system) VALUES
    ('10000000-0000-4000-8000-000000000001', NULL, 'Salary', 'INCOME', TRUE),
    ('10000000-0000-4000-8000-000000000002', NULL, 'Freelance', 'INCOME', TRUE),
    ('10000000-0000-4000-8000-000000000003', NULL, 'Business', 'INCOME', TRUE),
    ('10000000-0000-4000-8000-000000000004', NULL, 'Investments', 'INCOME', TRUE),
    ('10000000-0000-4000-8000-000000000005', NULL, 'Gifts', 'INCOME', TRUE),
    ('10000000-0000-4000-8000-000000000006', NULL, 'Other Income', 'INCOME', TRUE);

-- Seed shared system default expense categories (user_id IS NULL, is_system = TRUE)
INSERT INTO categories (id, user_id, name, type, is_system) VALUES
    ('20000000-0000-4000-8000-000000000001', NULL, 'Food & Dining', 'EXPENSE', TRUE),
    ('20000000-0000-4000-8000-000000000002', NULL, 'Groceries', 'EXPENSE', TRUE),
    ('20000000-0000-4000-8000-000000000003', NULL, 'Transportation', 'EXPENSE', TRUE),
    ('20000000-0000-4000-8000-000000000004', NULL, 'Shopping', 'EXPENSE', TRUE),
    ('20000000-0000-4000-8000-000000000005', NULL, 'Entertainment', 'EXPENSE', TRUE),
    ('20000000-0000-4000-8000-000000000006', NULL, 'Bills & Utilities', 'EXPENSE', TRUE),
    ('20000000-0000-4000-8000-000000000007', NULL, 'Rent', 'EXPENSE', TRUE),
    ('20000000-0000-4000-8000-000000000008', NULL, 'Education', 'EXPENSE', TRUE),
    ('20000000-0000-4000-8000-000000000009', NULL, 'Health', 'EXPENSE', TRUE),
    ('20000000-0000-4000-8000-000000000010', NULL, 'Travel', 'EXPENSE', TRUE),
    ('20000000-0000-4000-8000-000000000011', NULL, 'Personal Care', 'EXPENSE', TRUE),
    ('20000000-0000-4000-8000-000000000012', NULL, 'Subscriptions', 'EXPENSE', TRUE),
    ('20000000-0000-4000-8000-000000000013', NULL, 'Other Expenses', 'EXPENSE', TRUE);
