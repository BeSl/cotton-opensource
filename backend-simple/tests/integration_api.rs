use axum::{
    body::{to_bytes, Body},
    http::{Request, StatusCode},
};
use cotton_backend::{build_app, config::Config};
use serde_json::{json, Value};
use tower::ServiceExt;

fn integration_config() -> Option<Config> {
    dotenvy::dotenv().ok();

    let database_url = std::env::var("TEST_DATABASE_URL")
        .or_else(|_| std::env::var("DATABASE_URL"))
        .ok()?;
    let redis_url = std::env::var("TEST_REDIS_URL")
        .or_else(|_| std::env::var("REDIS_URL"))
        .ok()?;

    Some(Config {
        database_url,
        redis_url,
        port: 8008,
        jwt_secret: "integration-test-secret".to_owned(),
        max_upload_size: 10 * 1024 * 1024,
        upload_dir: "./target/test-uploads".to_owned(),
        ws_max_message_size: 65_536,
        ws_idle_timeout_secs: 60,
        ws_heartbeat_interval_secs: 20,
        ws_allowed_origins: vec![],
        event_stream_name: "cotton:test:events".to_owned(),
        ws_presence_ttl_secs: 90,
        livekit_url: None,
        livekit_health_url: None,
        livekit_api_key: None,
        livekit_api_secret: None,
    })
}

async fn response_json(response: axum::response::Response) -> Value {
    let bytes = to_bytes(response.into_body(), usize::MAX).await.expect("body bytes");
    serde_json::from_slice(&bytes).expect("json body")
}

#[tokio::test]
#[ignore = "requires TEST_DATABASE_URL/TEST_REDIS_URL and a running Postgres/Redis"]
async fn health_and_ready_endpoints_report_status() {
    let config = integration_config().expect("integration config");
    let app = build_app(config).await.expect("build app");

    let health = app
        .clone()
        .oneshot(Request::builder().uri("/health").body(Body::empty()).unwrap())
        .await
        .expect("health response");
    assert_eq!(health.status(), StatusCode::OK);
    assert_eq!(response_json(health).await, json!({ "status": "ok" }));

    let ready = app
        .oneshot(Request::builder().uri("/ready").body(Body::empty()).unwrap())
        .await
        .expect("ready response");
    assert_eq!(ready.status(), StatusCode::OK);
    assert_eq!(response_json(ready).await, json!({ "status": "ready" }));
}

#[tokio::test]
#[ignore = "requires TEST_DATABASE_URL/TEST_REDIS_URL and a running Postgres/Redis"]
async fn register_then_login_returns_a_token_and_user() {
    let config = integration_config().expect("integration config");
    let app = build_app(config).await.expect("build app");

    let username = format!("tester-{}", uuid::Uuid::new_v4().simple());
    let email = format!("{username}@example.com");
    let password = "secret-password";

    let register_response = app
        .clone()
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/auth/register")
                .header("content-type", "application/json")
                .body(Body::from(
                    json!({
                        "username": username,
                        "email": email,
                        "password": password,
                        "display_name": "Integration Tester"
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .expect("register response");
    assert_eq!(register_response.status(), StatusCode::OK);
    let register_json = response_json(register_response).await;
    assert!(register_json.get("token").and_then(Value::as_str).is_some());
    assert_eq!(
        register_json
            .get("user")
            .and_then(|user| user.get("username"))
            .and_then(Value::as_str),
        Some(username.as_str())
    );

    let login_response = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/auth/login")
                .header("content-type", "application/json")
                .body(Body::from(
                    json!({
                        "username": username,
                        "password": password
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .expect("login response");
    assert_eq!(login_response.status(), StatusCode::OK);
    let login_json = response_json(login_response).await;
    assert!(login_json.get("token").and_then(Value::as_str).is_some());
    assert_eq!(
        login_json
            .get("user")
            .and_then(|user| user.get("email"))
            .and_then(Value::as_str),
        Some(email.as_str())
    );
}
