use axum::{
    body::{to_bytes, Body},
    http::{Request, StatusCode},
};
use cotton_backend::{build_app, config::Config};
use futures_util::{SinkExt, StreamExt};
use reqwest::Client;
use serde_json::{json, Value};
use tokio::task::JoinHandle;
use tokio::time::{timeout, Duration};
use tokio_tungstenite::{connect_async, tungstenite::Message as WsMessage};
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
        request_timeout_secs: 30,
        readiness_probe_timeout_secs: 5,
        jwt_secret: "integration-test-secret".to_owned(),
        jwt_issuer: "cotton-backend".to_owned(),
        jwt_audience: "cotton-clients".to_owned(),
        jwt_ttl_hours: 168,
        refresh_token_ttl_days: 30,
        auth_min_password_length: 10,
        max_message_length: 4000,
        max_search_query_length: 120,
        max_upload_size: 10 * 1024 * 1024,
        upload_dir: "./target/test-uploads".to_owned(),
        ws_max_message_size: 65_536,
        ws_max_binary_size: 8_192,
        ws_max_frame_size: 1_048_576,
        api_rate_limit_per_minute: 120,
        auth_rate_limit_per_minute: 10,
        auth_register_rate_limit_per_hour: 3,
        auth_identity_rate_limit_per_minute: 8,
        messages_rate_limit_per_minute: 60,
        avatar_rate_limit_per_minute: 10,
        users_rate_limit_per_minute: 30,
        rooms_rate_limit_per_minute: 30,
        ws_connect_rate_limit_per_minute: 20,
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
    let bytes = to_bytes(response.into_body(), usize::MAX)
        .await
        .expect("body bytes");
    serde_json::from_slice(&bytes).expect("json body")
}

struct TestServer {
    base_url: String,
    ws_url: String,
    _task: JoinHandle<()>,
}

async fn spawn_test_server() -> TestServer {
    let config = integration_config().expect("integration config");
    let app = build_app(config).await.expect("build app");
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0")
        .await
        .expect("bind listener");
    let addr = listener.local_addr().expect("local addr");
    let task = tokio::spawn(async move {
        axum::serve(listener, app).await.expect("serve app");
    });

    TestServer {
        base_url: format!("http://{}", addr),
        ws_url: format!("ws://{}/ws", addr),
        _task: task,
    }
}

async fn register_user(client: &Client, base_url: &str, username: &str) -> (String, Value) {
    let body = json!({
        "username": username,
        "email": format!("{username}@example.com"),
        "password": "secret-password",
        "display_name": username,
    })
    .to_string();
    let response = client
        .post(format!("{base_url}/api/v1/auth/register"))
        .header("content-type", "application/json")
        .body(body)
        .send()
        .await
        .expect("register request");

    assert_eq!(response.status(), StatusCode::OK);
    let payload = serde_json::from_str::<Value>(&response.text().await.expect("register text"))
        .expect("register json");
    (
        payload["token"].as_str().expect("token").to_string(),
        payload["user"].clone(),
    )
}

async fn create_direct_room(
    client: &Client,
    base_url: &str,
    token: &str,
    target_user_id: &str,
) -> Value {
    let body = json!({ "user_id": target_user_id }).to_string();
    let response = client
        .post(format!("{base_url}/api/v1/rooms/direct"))
        .bearer_auth(token)
        .header("content-type", "application/json")
        .body(body)
        .send()
        .await
        .expect("create direct room");

    assert_eq!(response.status(), StatusCode::OK);
    serde_json::from_str::<Value>(&response.text().await.expect("room text")).expect("room json")
}

async fn send_message(
    client: &Client,
    base_url: &str,
    token: &str,
    room_id: &str,
    content: &str,
) -> Value {
    let body = json!({
        "content": content,
        "message_type": "text"
    })
    .to_string();
    let response = client
        .post(format!("{base_url}/api/v1/messages/{room_id}"))
        .bearer_auth(token)
        .header("content-type", "application/json")
        .body(body)
        .send()
        .await
        .expect("send message");

    assert_eq!(response.status(), StatusCode::OK);
    serde_json::from_str::<Value>(&response.text().await.expect("message text"))
        .expect("message json")
}

async fn get_message_page(client: &Client, base_url: &str, token: &str, room_id: &str) -> Value {
    let response = client
        .get(format!("{base_url}/api/v1/messages/{room_id}?limit=20"))
        .bearer_auth(token)
        .send()
        .await
        .expect("get messages");

    assert_eq!(response.status(), StatusCode::OK);
    serde_json::from_str::<Value>(&response.text().await.expect("message page text"))
        .expect("message page json")
}

async fn read_ws_event_until<F>(
    socket: &mut tokio_tungstenite::WebSocketStream<
        tokio_tungstenite::MaybeTlsStream<tokio::net::TcpStream>,
    >,
    predicate: F,
) -> Value
where
    F: Fn(&Value) -> bool,
{
    timeout(Duration::from_secs(5), async {
        loop {
            let next = socket.next().await.expect("ws message").expect("ws frame");
            if let WsMessage::Text(text) = next {
                let payload = serde_json::from_str::<Value>(&text).expect("ws json");
                if predicate(&payload) {
                    return payload;
                }
            }
        }
    })
    .await
    .expect("timed out waiting for websocket event")
}

async fn connect_ws(
    ws_url: &str,
    token: &str,
) -> tokio_tungstenite::WebSocketStream<tokio_tungstenite::MaybeTlsStream<tokio::net::TcpStream>> {
    let (socket, _) = connect_async(format!("{ws_url}?token={token}"))
        .await
        .expect("connect websocket");
    socket
}

#[tokio::test]
#[ignore = "requires TEST_DATABASE_URL/TEST_REDIS_URL and a running Postgres/Redis"]
async fn health_and_ready_endpoints_report_status() {
    let config = integration_config().expect("integration config");
    let app = build_app(config).await.expect("build app");

    let health = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/health")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .expect("health response");
    assert_eq!(health.status(), StatusCode::OK);
    assert_eq!(response_json(health).await, json!({ "status": "ok" }));

    let live = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/live")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .expect("live response");
    assert_eq!(live.status(), StatusCode::OK);
    assert_eq!(response_json(live).await, json!({ "status": "ok" }));

    let ready = app
        .oneshot(
            Request::builder()
                .uri("/ready")
                .body(Body::empty())
                .unwrap(),
        )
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

#[tokio::test]
#[ignore = "requires TEST_DATABASE_URL/TEST_REDIS_URL and a running Postgres/Redis"]
async fn receipts_and_websocket_events_follow_expected_contract() {
    let server = spawn_test_server().await;
    let client = Client::new();

    let (alice_token, alice_user) = register_user(
        &client,
        &server.base_url,
        &format!("alice-{}", uuid::Uuid::new_v4().simple()),
    )
    .await;
    let (bob_token, bob_user) = register_user(
        &client,
        &server.base_url,
        &format!("bob-{}", uuid::Uuid::new_v4().simple()),
    )
    .await;
    let room = create_direct_room(
        &client,
        &server.base_url,
        &alice_token,
        bob_user["id"].as_str().expect("bob user id"),
    )
    .await;
    let room_id = room["id"].as_str().expect("room id");

    let mut alice_ws = connect_ws(&server.ws_url, &alice_token).await;
    let mut bob_ws = connect_ws(&server.ws_url, &bob_token).await;

    bob_ws
        .send(WsMessage::Text(
            json!({
                "kind": "typing",
                "typing": {
                    "room_id": room_id,
                    "is_typing": true
                }
            })
            .to_string()
            .into(),
        ))
        .await
        .expect("send typing command");

    let typing_event =
        read_ws_event_until(&mut alice_ws, |payload| payload["kind"] == "typing.updated").await;
    assert_eq!(typing_event["typing"]["room_id"], room_id);
    assert_eq!(
        typing_event["typing"]["user_id"],
        bob_user["id"].as_str().expect("bob id")
    );
    assert_eq!(typing_event["typing"]["is_typing"], true);

    let message = send_message(
        &client,
        &server.base_url,
        &alice_token,
        room_id,
        "Hello Bob",
    )
    .await;
    let message_id = message["id"].as_str().expect("message id");

    let initial_page = get_message_page(&client, &server.base_url, &bob_token, room_id).await;
    assert_eq!(initial_page["items"][0]["id"], message_id);
    assert_eq!(initial_page["items"][0]["receipts"]["total_recipients"], 1);
    assert_eq!(initial_page["items"][0]["receipts"]["delivered_count"], 0);
    assert_eq!(initial_page["items"][0]["receipts"]["read_count"], 0);
    assert_eq!(initial_page["limit"], 20);
    assert!(initial_page["has_more"].is_boolean());
    assert!(initial_page.get("next_cursor").is_some());

    let delivered_response = client
        .post(format!(
            "{}/api/v1/messages/{}/receipts/delivered",
            server.base_url, room_id
        ))
        .bearer_auth(&bob_token)
        .header("content-type", "application/json")
        .body(json!({ "message_ids": [message_id, message_id] }).to_string())
        .send()
        .await
        .expect("mark delivered");
    assert_eq!(delivered_response.status(), StatusCode::OK);

    let delivered_event = read_ws_event_until(&mut alice_ws, |payload| {
        payload["kind"] == "message.receipt"
            && payload["receipt"]["message_id"] == message_id
            && payload["receipt"]["delivered_count"] == 1
    })
    .await;
    assert_eq!(delivered_event["room_id"], room_id);
    assert_eq!(delivered_event["receipt"]["read_count"], 0);

    let read_response = client
        .post(format!(
            "{}/api/v1/messages/{}/receipts/read",
            server.base_url, room_id
        ))
        .bearer_auth(&bob_token)
        .header("content-type", "application/json")
        .body(json!({ "message_ids": [message_id] }).to_string())
        .send()
        .await
        .expect("mark read");
    assert_eq!(read_response.status(), StatusCode::OK);

    let read_event = read_ws_event_until(&mut alice_ws, |payload| {
        payload["kind"] == "message.receipt"
            && payload["receipt"]["message_id"] == message_id
            && payload["receipt"]["read_count"] == 1
    })
    .await;
    assert_eq!(read_event["receipt"]["delivered_count"], 1);

    let after_read_page = get_message_page(&client, &server.base_url, &bob_token, room_id).await;
    assert_eq!(
        after_read_page["items"][0]["receipts"]["delivered_count"],
        1
    );
    assert_eq!(after_read_page["items"][0]["receipts"]["read_count"], 1);

    let _ = alice_user;
}
