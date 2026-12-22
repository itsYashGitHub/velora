-- Milestone 5: Persistent in-app notifications with strict per-user deduplication
-- and optional user-configurable low-balance alert threshold on financial_profiles.

ALTER TABLE financial_profiles
    ADD COLUMN low_balance_threshold NUMERIC(19, 2);

ALTER TABLE financial_profiles
    ADD CONSTRAINT chk_financial_profiles_low_balance_threshold_non_negative
        CHECK (low_balance_threshold IS NULL OR low_balance_threshold >= 0);

CREATE TABLE notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    type VARCHAR(32) NOT NULL,
    title VARCHAR(140) NOT NULL,
    description VARCHAR(600) NOT NULL,
    severity VARCHAR(16) NOT NULL,
    status VARCHAR(16) NOT NULL DEFAULT 'UNREAD',
    related_entity_type VARCHAR(40),
    related_entity_id UUID,
    dedup_key VARCHAR(180) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    read_at TIMESTAMPTZ,
    dismissed_at TIMESTAMPTZ,
    CONSTRAINT fk_notifications_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT uq_notifications_user_dedup UNIQUE (user_id, dedup_key),
    CONSTRAINT chk_notifications_type CHECK (
        type IN (
            'BUDGET_WARNING',
            'BUDGET_EXCEEDED',
            'PROJECTED_OVERSPENDING',
            'UNUSUAL_SPENDING',
            'LOW_BALANCE',
            'UPCOMING_INCOME',
            'UPCOMING_EMI',
            'UPCOMING_SUBSCRIPTION',
            'FINANCIAL_INSIGHT'
        )
    ),
    CONSTRAINT chk_notifications_severity CHECK (severity IN ('INFO', 'WARNING', 'CRITICAL')),
    CONSTRAINT chk_notifications_status CHECK (status IN ('UNREAD', 'READ', 'DISMISSED')),
    CONSTRAINT chk_notifications_title_not_blank CHECK (LENGTH(BTRIM(title)) > 0),
    CONSTRAINT chk_notifications_description_not_blank CHECK (LENGTH(BTRIM(description)) > 0),
    CONSTRAINT chk_notifications_dedup_key_not_blank CHECK (LENGTH(BTRIM(dedup_key)) > 0)
);

CREATE INDEX idx_notifications_user_created
    ON notifications (user_id, created_at DESC);

CREATE INDEX idx_notifications_user_status_created
    ON notifications (user_id, status, created_at DESC);
