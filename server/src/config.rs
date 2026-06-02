use serde::Deserialize;

#[derive(Debug, Clone, Deserialize)]
pub struct Config {
    pub database_url: String,
    pub redis_url: String,
    pub port: u16,
    pub request_timeout_secs: u64,
    /// Per-check wall time for DB/Redis in `/ready` so orchestrators do not hang on a wedged dependency.
    pub readiness_probe_timeout_secs: u64,
    pub jwt_secret: String,
    pub jwt_issuer: String,
    pub jwt_audience: String,
    pub jwt_ttl_hours: i64,
    pub refresh_token_ttl_days: i64,
    pub auth_min_password_length: usize,
    pub max_message_length: usize,
    pub max_search_query_length: usize,
    pub max_upload_size: usize,
    pub upload_dir: String,
    pub ws_max_message_size: usize,
    pub ws_max_binary_size: usize,
    /// Hard cap on a single WebSocket frame at the protocol layer (Axum / tungstenite).
    pub ws_max_frame_size: usize,
    pub ws_idle_timeout_secs: u64,
    pub ws_heartbeat_interval_secs: u64,
    pub api_rate_limit_per_minute: usize,
    pub auth_rate_limit_per_minute: usize,
    pub auth_register_rate_limit_per_hour: usize,
    pub auth_identity_rate_limit_per_minute: usize,
    pub messages_rate_limit_per_minute: usize,
    pub avatar_rate_limit_per_minute: usize,
    pub users_rate_limit_per_minute: usize,
    pub rooms_rate_limit_per_minute: usize,
    pub ws_connect_rate_limit_per_minute: usize,
    pub ws_allowed_origins: Vec<String>,
    pub event_stream_name: String,
    pub ws_presence_ttl_secs: u64,
    pub livekit_url: Option<String>,
    pub livekit_health_url: Option<String>,
    pub livekit_api_key: Option<String>,
    pub livekit_api_secret: Option<String>,
}

impl Config {
    pub fn load() -> anyhow::Result<Self> {
        dotenvy::dotenv().ok();

        let jwt_secret =
            std::env::var("JWT_SECRET").unwrap_or_else(|_| "change-me-in-production".to_string());
        let app_env = std::env::var("APP_ENV").unwrap_or_else(|_| "development".to_string());
        let mut ws_allowed_origins: Vec<String> = std::env::var("WS_ALLOWED_ORIGINS")
            .unwrap_or_default()
            .split(',')
            .map(str::trim)
            .filter(|value| !value.is_empty())
            .map(ToOwned::to_owned)
            .collect();

        if app_env != "development" && jwt_secret == "change-me-in-production" {
            anyhow::bail!("JWT_SECRET must be set to a strong value outside development");
        }

        let desktop_origins = [
            "tauri://localhost",
            "http://tauri.localhost",
            "https://tauri.localhost",
        ];
        let development_origins = [
            "http://localhost:1420",
            "http://127.0.0.1:1420",
            "http://localhost:4173",
            "http://127.0.0.1:4173",
            "http://localhost:5173",
            "http://127.0.0.1:5173",
        ];

        for origin in desktop_origins {
            if !ws_allowed_origins.iter().any(|allowed| allowed == origin) {
                ws_allowed_origins.push(origin.to_string());
            }
        }

        if app_env == "development" {
            for origin in development_origins {
                if !ws_allowed_origins.iter().any(|allowed| allowed == origin) {
                    ws_allowed_origins.push(origin.to_string());
                }
            }
        }

        let ws_max_message_size: usize = std::env::var("WS_MAX_MESSAGE_SIZE")
            .unwrap_or_else(|_| "65536".to_string())
            .parse()?;
        let ws_max_binary_size: usize = std::env::var("WS_MAX_BINARY_SIZE")
            .unwrap_or_else(|_| "8192".to_string())
            .parse()?;
        let ws_max_frame_size: usize = std::env::var("WS_MAX_FRAME_SIZE")
            .ok()
            .and_then(|raw| raw.parse().ok())
            .unwrap_or_else(|| {
                (ws_max_message_size.max(ws_max_binary_size))
                    .saturating_mul(4)
                    .max(1_048_576)
                    .min(16 * 1024 * 1024)
            });

        Ok(Self {
            database_url: std::env::var("DATABASE_URL")
                .unwrap_or_else(|_| "postgres://cotton:cotton@localhost/cotton".to_string()),
            redis_url: std::env::var("REDIS_URL")
                .unwrap_or_else(|_| "redis://127.0.0.1/".to_string()),
            port: std::env::var("PORT")
                .unwrap_or_else(|_| "8008".to_string())
                .parse()?,
            request_timeout_secs: std::env::var("REQUEST_TIMEOUT_SECS")
                .unwrap_or_else(|_| "30".to_string())
                .parse()?,
            readiness_probe_timeout_secs: std::env::var("READINESS_PROBE_TIMEOUT_SECS")
                .unwrap_or_else(|_| "5".to_string())
                .parse()?,
            jwt_secret,
            jwt_issuer: std::env::var("JWT_ISSUER")
                .unwrap_or_else(|_| "cotton-backend".to_string()),
            jwt_audience: std::env::var("JWT_AUDIENCE")
                .unwrap_or_else(|_| "cotton-clients".to_string()),
            jwt_ttl_hours: std::env::var("JWT_TTL_HOURS")
                .unwrap_or_else(|_| "168".to_string())
                .parse()?,
            refresh_token_ttl_days: std::env::var("REFRESH_TOKEN_TTL_DAYS")
                .unwrap_or_else(|_| "30".to_string())
                .parse()?,
            auth_min_password_length: std::env::var("AUTH_MIN_PASSWORD_LENGTH")
                .unwrap_or_else(|_| "10".to_string())
                .parse()?,
            max_message_length: std::env::var("MAX_MESSAGE_LENGTH")
                .unwrap_or_else(|_| "4000".to_string())
                .parse()?,
            max_search_query_length: std::env::var("MAX_SEARCH_QUERY_LENGTH")
                .unwrap_or_else(|_| "120".to_string())
                .parse()?,
            max_upload_size: std::env::var("MAX_UPLOAD_SIZE")
                .unwrap_or_else(|_| "10485760".to_string()) // 10MB
                .parse()?,
            upload_dir: std::env::var("UPLOAD_DIR").unwrap_or_else(|_| "./uploads".to_string()),
            ws_max_message_size,
            ws_max_binary_size,
            ws_max_frame_size,
            ws_idle_timeout_secs: std::env::var("WS_IDLE_TIMEOUT_SECS")
                .unwrap_or_else(|_| "60".to_string())
                .parse()?,
            ws_heartbeat_interval_secs: std::env::var("WS_HEARTBEAT_INTERVAL_SECS")
                .unwrap_or_else(|_| "20".to_string())
                .parse()?,
            api_rate_limit_per_minute: std::env::var("API_RATE_LIMIT_PER_MINUTE")
                .unwrap_or_else(|_| "120".to_string())
                .parse()?,
            auth_rate_limit_per_minute: std::env::var("AUTH_RATE_LIMIT_PER_MINUTE")
                .unwrap_or_else(|_| "10".to_string())
                .parse()?,
            auth_register_rate_limit_per_hour: std::env::var("AUTH_REGISTER_RATE_LIMIT_PER_HOUR")
                .unwrap_or_else(|_| "3".to_string())
                .parse()?,
            auth_identity_rate_limit_per_minute: std::env::var(
                "AUTH_IDENTITY_RATE_LIMIT_PER_MINUTE",
            )
            .unwrap_or_else(|_| "8".to_string())
            .parse()?,
            messages_rate_limit_per_minute: std::env::var("MESSAGES_RATE_LIMIT_PER_MINUTE")
                .unwrap_or_else(|_| "60".to_string())
                .parse()?,
            avatar_rate_limit_per_minute: std::env::var("AVATAR_RATE_LIMIT_PER_MINUTE")
                .unwrap_or_else(|_| "10".to_string())
                .parse()?,
            users_rate_limit_per_minute: std::env::var("USERS_RATE_LIMIT_PER_MINUTE")
                .unwrap_or_else(|_| "30".to_string())
                .parse()?,
            rooms_rate_limit_per_minute: std::env::var("ROOMS_RATE_LIMIT_PER_MINUTE")
                .unwrap_or_else(|_| "30".to_string())
                .parse()?,
            ws_connect_rate_limit_per_minute: std::env::var("WS_CONNECT_RATE_LIMIT_PER_MINUTE")
                .unwrap_or_else(|_| "20".to_string())
                .parse()?,
            ws_allowed_origins,
            event_stream_name: std::env::var("EVENT_STREAM_NAME")
                .unwrap_or_else(|_| "cotton:events".to_string()),
            ws_presence_ttl_secs: std::env::var("WS_PRESENCE_TTL_SECS")
                .unwrap_or_else(|_| "90".to_string())
                .parse()?,
            livekit_url: std::env::var("LIVEKIT_URL")
                .ok()
                .filter(|value| !value.trim().is_empty()),
            livekit_health_url: std::env::var("LIVEKIT_HEALTH_URL")
                .ok()
                .filter(|value| !value.trim().is_empty()),
            livekit_api_key: std::env::var("LIVEKIT_API_KEY")
                .ok()
                .filter(|value| !value.trim().is_empty()),
            livekit_api_secret: std::env::var("LIVEKIT_API_SECRET")
                .ok()
                .filter(|value| !value.trim().is_empty()),
        })
    }
}
