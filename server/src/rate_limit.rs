use std::{
    collections::HashMap,
    sync::Arc,
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};

use axum::{
    body::Body,
    http::{HeaderMap, Request},
    middleware::Next,
    response::{IntoResponse, Response},
};
use redis::{AsyncCommands, Client};
use tokio::sync::Mutex;

use crate::error::AppError;

#[derive(Clone)]
pub struct RateLimiter {
    redis_client: Client,
    fallback_buckets: Arc<Mutex<HashMap<String, Vec<Instant>>>>,
}

#[derive(Clone, Copy)]
pub struct BucketPolicy {
    pub name: &'static str,
    pub limit: usize,
    pub window: Duration,
}

impl RateLimiter {
    pub fn new(redis_url: &str) -> anyhow::Result<Self> {
        Ok(Self {
            redis_client: Client::open(redis_url)?,
            fallback_buckets: Arc::new(Mutex::new(HashMap::new())),
        })
    }

    pub fn spawn_cleanup(&self) {
        let buckets = self.fallback_buckets.clone();
        tokio::spawn(async move {
            let mut interval = tokio::time::interval(Duration::from_secs(300));
            loop {
                interval.tick().await;
                let now = Instant::now();
                let mut guard = buckets.lock().await;
                guard.retain(|_, entries| {
                    entries
                        .retain(|instant| now.duration_since(*instant) <= Duration::from_secs(300));
                    !entries.is_empty()
                });
            }
        });
    }

    async fn allow_via_redis(
        &self,
        key: &str,
        limit: usize,
        window: Duration,
    ) -> anyhow::Result<bool> {
        let mut connection = self.redis_client.get_multiplexed_async_connection().await?;
        let count: i64 = connection.incr(key, 1).await?;
        if count == 1 {
            let _: () = connection.expire(key, window.as_secs() as i64).await?;
        }
        Ok((count as usize) <= limit)
    }

    async fn allow_via_memory(&self, key: &str, limit: usize, window: Duration) -> bool {
        let now = Instant::now();
        let mut buckets = self.fallback_buckets.lock().await;
        let entries = buckets.entry(key.to_string()).or_default();
        entries.retain(|instant| now.duration_since(*instant) <= window);
        if entries.len() >= limit {
            return false;
        }
        entries.push(now);
        true
    }

    pub async fn allow(&self, actor: &str, bucket: &str, limit: usize, window: Duration) -> bool {
        let window_secs = window.as_secs().max(1);
        let now_secs = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|duration| duration.as_secs())
            .unwrap_or_default();
        let slot = now_secs / window_secs;
        let redis_key = format!("cotton:rate-limit:{bucket}:{actor}:{slot}");

        match self.allow_via_redis(&redis_key, limit, window).await {
            Ok(result) => result,
            Err(error) => {
                tracing::warn!(
                    ?error,
                    bucket,
                    actor,
                    "redis rate limit unavailable, using in-memory fallback"
                );
                self.allow_via_memory(&redis_key, limit, window).await
            }
        }
    }
}

fn resolve_actor(headers: &HeaderMap) -> String {
    headers
        .get("x-forwarded-for")
        .and_then(|value| value.to_str().ok())
        .and_then(|value| value.split(',').next())
        .or_else(|| {
            headers
                .get("x-real-ip")
                .and_then(|value| value.to_str().ok())
        })
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .unwrap_or("anonymous")
        .to_string()
}

fn bucket_for_path(path: &str) -> (&'static str, usize, Duration) {
    if path == "/api/v1/auth/register" {
        ("auth-register", 3, Duration::from_secs(3600))
    } else if path.starts_with("/api/v1/auth/") {
        ("auth", 10, Duration::from_secs(60))
    } else if path.starts_with("/api/v1/messages/") {
        ("messages", 60, Duration::from_secs(60))
    } else if path == "/api/v1/users/me/avatar" {
        ("avatar", 10, Duration::from_secs(60))
    } else if path.starts_with("/api/v1/users/") {
        ("users", 30, Duration::from_secs(60))
    } else if path.starts_with("/api/v1/rooms/") || path == "/api/v1/rooms" {
        ("rooms", 30, Duration::from_secs(60))
    } else {
        ("api", 120, Duration::from_secs(60))
    }
}

pub fn websocket_connect_policy(limit: usize) -> BucketPolicy {
    BucketPolicy {
        name: "ws-connect",
        limit,
        window: Duration::from_secs(60),
    }
}

pub async fn is_allowed_for_headers(
    limiter: &RateLimiter,
    headers: &HeaderMap,
    policy: BucketPolicy,
) -> bool {
    let actor = resolve_actor(headers);
    limiter
        .allow(&actor, policy.name, policy.limit, policy.window)
        .await
}

pub async fn middleware(
    axum::extract::State(limiter): axum::extract::State<RateLimiter>,
    req: Request<Body>,
    next: Next,
) -> Response {
    let actor = resolve_actor(req.headers());
    let (bucket, limit, window) = bucket_for_path(req.uri().path());

    if !limiter.allow(&actor, bucket, limit, window).await {
        return AppError::RateLimited("Too many requests".to_string()).into_response();
    }

    next.run(req).await
}
