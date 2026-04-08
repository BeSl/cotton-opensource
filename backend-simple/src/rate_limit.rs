use std::{
    collections::HashMap,
    sync::Arc,
    time::{Duration, Instant},
};

use axum::{
    http::{Request, StatusCode},
    middleware::Next,
    response::{IntoResponse, Response},
};
use tokio::sync::Mutex;

#[derive(Clone, Default)]
pub struct RateLimiter {
    buckets: Arc<Mutex<HashMap<String, Vec<Instant>>>>,
}

impl RateLimiter {
    pub fn new() -> Self {
        Self::default()
    }

    pub async fn allow(&self, key: &str, limit: usize, window: Duration) -> bool {
        let now = Instant::now();
        let mut buckets = self.buckets.lock().await;
        let entries = buckets.entry(key.to_string()).or_default();
        entries.retain(|instant| now.duration_since(*instant) <= window);
        if entries.len() >= limit {
            return false;
        }
        entries.push(now);
        true
    }
}

pub async fn middleware(
    axum::extract::State(limiter): axum::extract::State<RateLimiter>,
    req: Request<axum::body::Body>,
    next: Next,
) -> Response {
    let key = req.uri().path().to_string();
    let (limit, window) = if key.contains("/auth/") {
        (10, Duration::from_secs(60))
    } else if key.contains("/messages/") {
        (30, Duration::from_secs(60))
    } else if key.contains("/users/me/avatar") {
        (10, Duration::from_secs(60))
    } else if key.contains("/users/me") {
        (20, Duration::from_secs(60))
    } else if key.contains("/rooms/") {
        (20, Duration::from_secs(60))
    } else {
        (60, Duration::from_secs(60))
    };

    if !limiter.allow(&key, limit, window).await {
        return (StatusCode::TOO_MANY_REQUESTS, "Too many requests").into_response();
    }

    next.run(req).await
}
