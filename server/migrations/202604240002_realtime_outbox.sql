CREATE TABLE IF NOT EXISTS realtime_outbox (
    id UUID PRIMARY KEY,
    event_kind VARCHAR(96) NOT NULL,
    payload JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    available_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    published_at TIMESTAMPTZ,
    attempts INTEGER NOT NULL DEFAULT 0,
    last_error TEXT
);

CREATE INDEX IF NOT EXISTS idx_realtime_outbox_ready
    ON realtime_outbox (published_at, available_at, created_at)
    WHERE published_at IS NULL;
