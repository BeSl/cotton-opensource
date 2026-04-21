use sqlx::{postgres::PgPoolOptions, PgPool};
use uuid::Uuid;

pub async fn insert_audit_log(
    pool: &PgPool,
    user_id: Option<Uuid>,
    session_id: Option<Uuid>,
    event_type: &str,
    ip_address: Option<&str>,
    user_agent: Option<&str>,
    metadata: serde_json::Value,
) -> anyhow::Result<()> {
    sqlx::query(
        r#"
        INSERT INTO audit_logs (id, user_id, session_id, event_type, ip_address, user_agent, metadata)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        "#,
    )
    .bind(Uuid::new_v4())
    .bind(user_id)
    .bind(session_id)
    .bind(event_type)
    .bind(ip_address)
    .bind(user_agent)
    .bind(metadata)
    .execute(pool)
    .await?;

    Ok(())
}

pub async fn init_pool(database_url: &str) -> anyhow::Result<PgPool> {
    let pool = PgPoolOptions::new()
        .max_connections(50)
        .connect(database_url)
        .await?;

    Ok(pool)
}

pub async fn run_migrations(pool: &PgPool) -> anyhow::Result<()> {
    let statements = [
        r#"
        CREATE TABLE IF NOT EXISTS users (
            id UUID PRIMARY KEY,
            username VARCHAR(255) UNIQUE NOT NULL,
            email VARCHAR(255) UNIQUE NOT NULL,
            password_hash VARCHAR(255) NOT NULL,
            display_name VARCHAR(255),
            avatar_url TEXT,
            bio TEXT,
            accent_color VARCHAR(32),
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
        "#,
        r#"
        CREATE TABLE IF NOT EXISTS rooms (
            id UUID PRIMARY KEY,
            name VARCHAR(255) NOT NULL,
            topic TEXT,
            creator_id UUID NOT NULL REFERENCES users(id),
            is_direct BOOLEAN NOT NULL DEFAULT FALSE,
            room_kind VARCHAR(32) NOT NULL DEFAULT 'group',
            server_id UUID REFERENCES rooms(id) ON DELETE CASCADE,
            position INTEGER NOT NULL DEFAULT 0,
            icon_url TEXT,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
        "#,
        r#"
        CREATE TABLE IF NOT EXISTS room_members (
            room_id UUID NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
            user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            pinned_at TIMESTAMPTZ,
            last_read_at TIMESTAMPTZ,
            PRIMARY KEY (room_id, user_id)
        )
        "#,
        r#"
        CREATE TABLE IF NOT EXISTS messages (
            id UUID PRIMARY KEY,
            room_id UUID NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
            sender_id UUID NOT NULL REFERENCES users(id),
            content TEXT NOT NULL,
            message_type VARCHAR(50) NOT NULL DEFAULT 'text',
            attachments JSONB NOT NULL DEFAULT '[]'::jsonb,
            reply_to_message_id UUID REFERENCES messages(id) ON DELETE SET NULL,
            thread_root_message_id UUID REFERENCES messages(id) ON DELETE SET NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            deleted_at TIMESTAMPTZ
        )
        "#,
        r#"
        ALTER TABLE messages
        ADD COLUMN IF NOT EXISTS attachments JSONB NOT NULL DEFAULT '[]'::jsonb
        "#,
        r#"
        ALTER TABLE messages
        ADD COLUMN IF NOT EXISTS reply_to_message_id UUID REFERENCES messages(id) ON DELETE SET NULL
        "#,
        r#"
        ALTER TABLE messages
        ADD COLUMN IF NOT EXISTS thread_root_message_id UUID REFERENCES messages(id) ON DELETE SET NULL
        "#,
        r#"
        ALTER TABLE room_members
        ADD COLUMN IF NOT EXISTS pinned_at TIMESTAMPTZ
        "#,
        r#"
        ALTER TABLE room_members
        ADD COLUMN IF NOT EXISTS last_read_at TIMESTAMPTZ
        "#,
        r#"
        ALTER TABLE messages
        ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        "#,
        r#"
        ALTER TABLE messages
        ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ
        "#,
        r#"
        ALTER TABLE users
        ADD COLUMN IF NOT EXISTS bio TEXT
        "#,
        r#"
        ALTER TABLE users
        ADD COLUMN IF NOT EXISTS accent_color VARCHAR(32)
        "#,
        r#"
        ALTER TABLE rooms
        ADD COLUMN IF NOT EXISTS room_kind VARCHAR(32) NOT NULL DEFAULT 'group'
        "#,
        r#"
        ALTER TABLE rooms
        ADD COLUMN IF NOT EXISTS server_id UUID REFERENCES rooms(id) ON DELETE CASCADE
        "#,
        r#"
        ALTER TABLE rooms
        ADD COLUMN IF NOT EXISTS position INTEGER NOT NULL DEFAULT 0
        "#,
        r#"
        ALTER TABLE rooms
        ADD COLUMN IF NOT EXISTS icon_url TEXT
        "#,
        "CREATE INDEX IF NOT EXISTS idx_messages_room_id ON messages(room_id)",
        "CREATE INDEX IF NOT EXISTS idx_messages_created_at ON messages(created_at)",
        "CREATE INDEX IF NOT EXISTS idx_messages_room_created_id ON messages(room_id, created_at DESC, id DESC)",
        "CREATE INDEX IF NOT EXISTS idx_messages_thread_root ON messages(thread_root_message_id, created_at ASC, id ASC)",
        "CREATE INDEX IF NOT EXISTS idx_room_members_user_id ON room_members(user_id)",
        "CREATE INDEX IF NOT EXISTS idx_room_members_room_user ON room_members(room_id, user_id)",
        "CREATE INDEX IF NOT EXISTS idx_room_members_pinned_at ON room_members(user_id, pinned_at DESC)",
        "CREATE INDEX IF NOT EXISTS idx_rooms_server_id ON rooms(server_id, position, created_at)",
        "CREATE INDEX IF NOT EXISTS idx_rooms_kind ON rooms(room_kind, updated_at DESC)",
        r#"
        CREATE TABLE IF NOT EXISTS message_receipts (
            message_id UUID NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
            user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            delivered_at TIMESTAMPTZ,
            read_at TIMESTAMPTZ,
            PRIMARY KEY (message_id, user_id)
        )
        "#,
        r#"
        CREATE TABLE IF NOT EXISTS message_reactions (
            message_id UUID NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
            user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            emoji TEXT NOT NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            PRIMARY KEY (message_id, user_id, emoji)
        )
        "#,
        r#"
        CREATE TABLE IF NOT EXISTS idempotency_keys (
            user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            operation VARCHAR(64) NOT NULL,
            idempotency_key VARCHAR(128) NOT NULL,
            response_body JSONB NOT NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            PRIMARY KEY (user_id, operation, idempotency_key)
        )
        "#,
        r#"
        CREATE TABLE IF NOT EXISTS user_sessions (
            id UUID PRIMARY KEY,
            user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            device_name VARCHAR(160) NOT NULL,
            platform VARCHAR(120),
            app_version VARCHAR(64),
            ip_address VARCHAR(80),
            user_agent TEXT,
            refresh_token_hash VARCHAR(128) NOT NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            last_used_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            expires_at TIMESTAMPTZ NOT NULL,
            revoked_at TIMESTAMPTZ
        )
        "#,
        r#"
        CREATE TABLE IF NOT EXISTS audit_logs (
            id UUID PRIMARY KEY,
            user_id UUID REFERENCES users(id) ON DELETE SET NULL,
            session_id UUID,
            event_type VARCHAR(96) NOT NULL,
            ip_address VARCHAR(80),
            user_agent TEXT,
            metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
        "#,
        "CREATE INDEX IF NOT EXISTS idx_message_receipts_user_id ON message_receipts(user_id)",
        "CREATE INDEX IF NOT EXISTS idx_message_receipts_message_id ON message_receipts(message_id)",
        "CREATE INDEX IF NOT EXISTS idx_message_receipts_message_user ON message_receipts(message_id, user_id)",
        "CREATE INDEX IF NOT EXISTS idx_message_reactions_message_id ON message_reactions(message_id, created_at DESC)",
        "CREATE INDEX IF NOT EXISTS idx_message_reactions_user_id ON message_reactions(user_id, created_at DESC)",
        "CREATE INDEX IF NOT EXISTS idx_idempotency_keys_created_at ON idempotency_keys(created_at)",
        "CREATE INDEX IF NOT EXISTS idx_user_sessions_user_id ON user_sessions(user_id, last_used_at DESC)",
        "CREATE INDEX IF NOT EXISTS idx_user_sessions_refresh_hash ON user_sessions(refresh_token_hash)",
        "CREATE INDEX IF NOT EXISTS idx_audit_logs_user_id ON audit_logs(user_id, created_at DESC)",
    ];

    for statement in statements {
        sqlx::query(statement).execute(pool).await?;
    }

    tracing::info!("Database migrations completed");
    Ok(())
}
