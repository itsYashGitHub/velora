-- Milestone 6: Velora AI conversation history, message persistence, and cached monthly AI reviews.
-- API keys and raw financial context prompts are never persisted.

CREATE TABLE ai_conversations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    title VARCHAR(120) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT fk_ai_conversations_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT chk_ai_conversations_title_not_blank CHECK (LENGTH(BTRIM(title)) > 0)
);

CREATE INDEX idx_ai_conversations_user_updated
    ON ai_conversations (user_id, updated_at DESC);

CREATE TABLE ai_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    conversation_id UUID NOT NULL,
    role VARCHAR(16) NOT NULL,
    content VARCHAR(6000) NOT NULL,
    metadata_json JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT fk_ai_messages_conversation FOREIGN KEY (conversation_id) REFERENCES ai_conversations (id) ON DELETE CASCADE,
    CONSTRAINT chk_ai_messages_role CHECK (role IN ('USER', 'ASSISTANT')),
    CONSTRAINT chk_ai_messages_content_not_blank CHECK (LENGTH(BTRIM(content)) > 0)
);

CREATE INDEX idx_ai_messages_conversation_created
    ON ai_messages (conversation_id, created_at ASC);

CREATE TABLE ai_monthly_reviews (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    year_month CHAR(7) NOT NULL,
    data_fingerprint VARCHAR(64) NOT NULL,
    summary_json JSONB NOT NULL,
    narrative TEXT NOT NULL,
    provider_used VARCHAR(64) NOT NULL,
    generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT fk_ai_monthly_reviews_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT uq_ai_monthly_reviews_user_month UNIQUE (user_id, year_month),
    CONSTRAINT chk_ai_monthly_reviews_month_format CHECK (year_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$')
);

CREATE INDEX idx_ai_monthly_reviews_user_month
    ON ai_monthly_reviews (user_id, year_month DESC);
