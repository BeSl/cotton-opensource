use axum::{
    error_handling::HandleErrorLayer,
    extract::DefaultBodyLimit,
    http::{header, HeaderValue, Method, StatusCode},
    middleware::from_fn_with_state,
    response::IntoResponse,
    routing::get,
    Router,
};
use serde::Serialize;
use std::sync::Arc;
use std::time::Duration;
use tower::{timeout::TimeoutLayer, BoxError, ServiceBuilder};
use tower_http::{
    cors::{Any, CorsLayer},
    set_header::SetResponseHeaderLayer,
    request_id::{MakeRequestUuid, PropagateRequestIdLayer, SetRequestIdLayer},
    services::ServeDir,
    trace::TraceLayer,
};

pub mod api;
pub mod auth;
pub mod config;
pub mod db;
pub mod error;
pub mod idempotency;
pub mod models;
pub mod outbox;
pub mod rate_limit;
pub mod realtime;
pub mod telemetry;
pub mod ws;

#[derive(Clone)]
pub struct AppState {
    pub db: sqlx::PgPool,
    pub config: config::Config,
    pub realtime_bus: Arc<realtime::RealtimeBus>,
    pub session_registry: Arc<realtime::SessionRegistry>,
    pub rate_limiter: rate_limit::RateLimiter,
}

/// Liveness: process is up and the HTTP stack answers. Use for Kubernetes `livenessProbe`
/// (or `/live`). Does **not** check Postgres/Redis — a blip there must not restart the pod.
#[derive(Serialize)]
struct HealthResponse {
    status: &'static str,
}

/// Readiness: dependencies required to serve traffic are reachable. Use for `readinessProbe`.
#[derive(Serialize)]
struct ReadyResponse {
    status: &'static str,
}

pub async fn build_app(config: config::Config) -> anyhow::Result<Router> {
    std::fs::create_dir_all(&config.upload_dir)?;

    let db_pool = db::init_pool(&config.database_url).await?;
    db::run_migrations(&db_pool).await?;
    let realtime_bus = Arc::new(realtime::RealtimeBus::new(&config)?);
    let session_registry = Arc::new(realtime::SessionRegistry::default());
    let rate_limiter = rate_limit::RateLimiter::new(&config.redis_url)?;
    rate_limiter.spawn_cleanup();

    tokio::spawn(realtime_bus.clone().subscribe(session_registry.clone()));
    outbox::spawn_dispatcher(db_pool.clone(), realtime_bus.clone());

    let state = AppState {
        db: db_pool,
        config: config.clone(),
        realtime_bus,
        session_registry,
        rate_limiter: rate_limiter.clone(),
    };

    let cors = build_cors_layer(&config)?;

    let api_stack = ServiceBuilder::new()
        .layer(HandleErrorLayer::new(|err: BoxError| async move {
            if err.is::<tower::timeout::error::Elapsed>() {
                return (
                    StatusCode::GATEWAY_TIMEOUT,
                    axum::Json(serde_json::json!({
                        "error": "request_timeout",
                        "message": "request took too long",
                    })),
                )
                    .into_response();
            }
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                axum::Json(serde_json::json!({
                    "error": "internal",
                    "message": "unexpected error",
                })),
            )
                .into_response()
        }))
        .layer(TimeoutLayer::new(Duration::from_secs(
            config.request_timeout_secs.max(1),
        )));

    Ok(Router::new()
        .route("/health", get(health_check))
        .route("/live", get(health_check))
        .route("/ready", get(ready_check))
        .nest(
            "/api/v1",
            api::routes()
                .route_layer(from_fn_with_state(
                    state.clone(),
                    rate_limit::middleware,
                ))
                .layer(api_stack),
        )
        .nest("/ws", ws::routes())
        .nest_service("/uploads", ServeDir::new(&config.upload_dir))
        .layer(SetRequestIdLayer::x_request_id(MakeRequestUuid))
        .layer(PropagateRequestIdLayer::x_request_id())
        .layer(
            TraceLayer::new_for_http().make_span_with(|request: &axum::http::Request<_>| {
                let request_id = request
                    .headers()
                    .get("x-request-id")
                    .and_then(|value| value.to_str().ok())
                    .unwrap_or("unknown");

                tracing::info_span!(
                    "http_request",
                    method = %request.method(),
                    uri = %request.uri(),
                    request_id = %request_id
                )
            }),
        )
        .layer(SetResponseHeaderLayer::if_not_present(
            header::X_CONTENT_TYPE_OPTIONS,
            HeaderValue::from_static("nosniff"),
        ))
        .layer(SetResponseHeaderLayer::if_not_present(
            header::X_FRAME_OPTIONS,
            HeaderValue::from_static("DENY"),
        ))
        .layer(SetResponseHeaderLayer::if_not_present(
            header::REFERRER_POLICY,
            HeaderValue::from_static("no-referrer"),
        ))
        .layer(SetResponseHeaderLayer::if_not_present(
            header::CACHE_CONTROL,
            HeaderValue::from_static("no-store"),
        ))
        .layer(SetResponseHeaderLayer::if_not_present(
            header::HeaderName::from_static("permissions-policy"),
            HeaderValue::from_static("camera=(), microphone=(), geolocation=()"),
        ))
        .layer(DefaultBodyLimit::max(config.max_upload_size))
        .layer(cors)
        .with_state(state))
}

pub use telemetry::init_tracing;

async fn health_check() -> axum::Json<HealthResponse> {
    axum::Json(HealthResponse { status: "ok" })
}

async fn ready_check(
    axum::extract::State(state): axum::extract::State<AppState>,
) -> std::result::Result<
    axum::Json<ReadyResponse>,
    (axum::http::StatusCode, axum::Json<serde_json::Value>),
> {
    let probe = Duration::from_secs(state.config.readiness_probe_timeout_secs.max(1));

    probe_dependency("database", probe, 3, || async {
        sqlx::query("SELECT 1")
            .execute(&state.db)
            .await
            .map(|_| ())
            .map_err(anyhow::Error::from)
    })
    .await?;

    probe_dependency("redis", probe, 3, || async { state.realtime_bus.ping().await }).await?;

    if let Some(ref url) = state.config.livekit_url {
        if url.trim().is_empty() {
            return Err((
                StatusCode::SERVICE_UNAVAILABLE,
                axum::Json(serde_json::json!({
                    "status": "unavailable",
                    "component": "livekit",
                })),
            ));
        }

        let health_url = state
            .config
            .livekit_health_url
            .clone()
            .filter(|value| !value.trim().is_empty())
            .unwrap_or_else(|| normalize_livekit_url(url));
        let livekit_timeout = Duration::from_secs(
            state
                .config
                .readiness_probe_timeout_secs
                .min(10)
                .max(1),
        );
        let client = reqwest::Client::builder()
            .timeout(livekit_timeout)
            .build()
            .map_err(|_| {
                (
                    StatusCode::SERVICE_UNAVAILABLE,
                    axum::Json(serde_json::json!({
                        "status": "unavailable",
                        "component": "livekit",
                    })),
                )
            })?;

        probe_dependency("livekit", probe, 2, || async {
            let response = client.get(&health_url).send().await?;
            if response.status().is_success()
                || response.status().is_redirection()
                || response.status().as_u16() == 404
            {
                Ok(())
            } else {
                Err(anyhow::anyhow!("unexpected status {}", response.status()))
            }
        })
        .await
        .map_err(|(status, body)| (status, body))?;
    }

    Ok(axum::Json(ReadyResponse { status: "ready" }))
}

fn normalize_livekit_url(url: &str) -> String {
    if let Some(stripped) = url.strip_prefix("wss://") {
        format!("https://{stripped}")
    } else if let Some(stripped) = url.strip_prefix("ws://") {
        format!("http://{stripped}")
    } else {
        url.to_string()
    }
}

fn build_cors_layer(config: &config::Config) -> anyhow::Result<CorsLayer> {
    let layer = CorsLayer::new()
        .allow_methods([Method::GET, Method::POST, Method::PATCH, Method::DELETE, Method::OPTIONS])
        .allow_headers([
            header::AUTHORIZATION,
            header::CONTENT_TYPE,
            header::HeaderName::from_static("x-idempotency-key"),
            header::HeaderName::from_static("x-device-name"),
            header::HeaderName::from_static("x-device-platform"),
            header::HeaderName::from_static("x-app-version"),
        ]);

    if config.ws_allowed_origins.is_empty() {
        Ok(layer.allow_origin(Any))
    } else {
        let origins: Result<Vec<HeaderValue>, _> = config
            .ws_allowed_origins
            .iter()
            .map(|origin| HeaderValue::from_str(origin))
            .collect();
        Ok(layer.allow_origin(origins?))
    }
}

async fn probe_dependency<F, Fut>(
    component: &'static str,
    timeout: Duration,
    attempts: usize,
    mut action: F,
) -> std::result::Result<(), (StatusCode, axum::Json<serde_json::Value>)>
where
    F: FnMut() -> Fut,
    Fut: std::future::Future<Output = anyhow::Result<()>>,
{
    let mut delay_ms = 100u64;
    let total_attempts = attempts.max(1);

    for attempt in 1..=total_attempts {
        match tokio::time::timeout(timeout, action()).await {
            Ok(Ok(())) => return Ok(()),
            Ok(Err(error)) => {
                tracing::warn!(component, attempt, ?error, "readiness probe failed");
            }
            Err(_) => {
                tracing::warn!(component, attempt, "readiness probe timed out");
            }
        }

        if attempt < total_attempts {
            tokio::time::sleep(Duration::from_millis(delay_ms)).await;
            delay_ms = (delay_ms * 2).min(500);
        }
    }

    Err((
        StatusCode::SERVICE_UNAVAILABLE,
        axum::Json(serde_json::json!({
            "status": "unavailable",
            "component": component,
        })),
    ))
}
