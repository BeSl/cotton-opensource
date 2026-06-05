use futures_util::{SinkExt, StreamExt};
use reqwest::header::{AUTHORIZATION, CONTENT_TYPE, HeaderMap, HeaderValue, USER_AGENT};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use std::time::Duration;
use tauri::Emitter;
use tauri_plugin_notification::NotificationExt;
use tokio::sync::{mpsc, Mutex};
use tokio_tungstenite::{connect_async, tungstenite::Message};

// Defaults intentionally point at a local backend. Real staging/production
// endpoints must be supplied at build/runtime via VITE_*/COTTON_* env vars
// (see desktop-app/.env.example) so no deployment-specific host is baked in.
const DEFAULT_DEV_API_BASE_URL: &str = "http://127.0.0.1:8008/api/v1";
const DEFAULT_STAGE_API_BASE_URL: &str = "http://127.0.0.1:8008/api/v1";
const DEFAULT_PROD_API_BASE_URL: &str = "http://127.0.0.1:8008/api/v1";
const REALTIME_EVENT_NAME: &str = "realtime:event";
const REALTIME_STATUS_NAME: &str = "realtime:status";
const MAX_PENDING_UPLOAD_BYTES: usize = 16 * 1024 * 1024;
const SNAPSHOT_SCHEMA_VERSION: u64 = 1;

#[derive(Clone)]
struct AuthApiState {
  client: reqwest::Client,
  api_base_url: String,
  ws_base_url: String,
  app_version: String,
}

#[derive(Clone)]
struct RealtimeState {
  next_bridge_id: Arc<AtomicU64>,
  connection: Arc<Mutex<Option<RealtimeBridge>>>,
}

struct RealtimeBridge {
  id: u64,
  outbound: mpsc::UnboundedSender<String>,
  runner: tauri::async_runtime::JoinHandle<()>,
}

struct AppRuntimeState {
  snapshot: Arc<Mutex<serde_json::Value>>,
  snapshot_path: PathBuf,
  uploads: Arc<Mutex<HashMap<String, PendingUpload>>>,
}

#[derive(Clone)]
struct PendingUpload {
  file_name: String,
  mime_type: String,
  bytes: Vec<u8>,
}

#[derive(Debug, Serialize, Deserialize)]
struct User {
  id: String,
  username: String,
  email: String,
  display_name: Option<String>,
  avatar_url: Option<String>,
  bio: Option<String>,
  accent_color: Option<String>,
  created_at: Option<String>,
  updated_at: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
struct UserSessionSummary {
  id: String,
  device_name: String,
  platform: Option<String>,
  app_version: Option<String>,
  ip_address: Option<String>,
  current: bool,
  created_at: String,
  last_used_at: String,
  expires_at: String,
}

#[derive(Debug, Serialize, Deserialize)]
struct AuthResponse {
  token: String,
  refresh_token: String,
  session: UserSessionSummary,
  user: User,
}

#[derive(Debug, Serialize, Deserialize)]
struct SessionMutationResponse {
  ok: bool,
  session_id: Option<String>,
  revoked_count: Option<u64>,
}

#[derive(Debug, Deserialize)]
struct ApiErrorPayload {
  error: Option<String>,
  message: Option<String>,
}

#[derive(Debug, Serialize)]
struct LoginRequest<'a> {
  username: &'a str,
  password: &'a str,
}

#[derive(Debug, Serialize)]
struct RegisterRequest<'a> {
  username: &'a str,
  email: &'a str,
  password: &'a str,
  display_name: Option<&'a str>,
}

#[derive(Debug, Serialize)]
struct RefreshTokenRequest<'a> {
  refresh_token: &'a str,
}

#[derive(Debug, Serialize)]
struct RevokeSessionRequest<'a> {
  session_id: &'a str,
}

#[derive(Debug, Serialize, Deserialize)]
struct ReadyResponse {
  status: String,
}

#[derive(Debug, Serialize)]
struct CurrentUserResult {
  user: User,
}

#[derive(Debug, Serialize, Deserialize)]
struct RoomMemberProfile {
  id: String,
  username: String,
  display_name: Option<String>,
  avatar_url: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
struct MessageAttachment {
  id: String,
  kind: String,
  url: String,
  mime_type: String,
  file_name: String,
  size_bytes: i64,
}

#[derive(Debug, Serialize, Deserialize)]
struct MessageSummary {
  id: String,
  content: String,
  message_type: Option<String>,
  attachments: Option<Vec<MessageAttachment>>,
  created_at: String,
  sender_id: String,
  sender_display_name: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
struct Room {
  id: String,
  name: String,
  topic: Option<String>,
  creator_id: String,
  is_direct: bool,
  room_kind: String,
  server_id: Option<String>,
  position: Option<i64>,
  icon_url: Option<String>,
  created_at: String,
  updated_at: String,
  direct_user: Option<RoomMemberProfile>,
  participants: Vec<RoomMemberProfile>,
  unread_count: i64,
  is_pinned: Option<bool>,
  pinned_at: Option<String>,
  last_read_at: Option<String>,
  last_message: Option<MessageSummary>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct RealtimeStatusPayload {
  status: String,
  reason: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
struct UploadSessionResult {
  session_id: String,
}

#[derive(Debug, Serialize, Deserialize)]
struct AuthCommandPayload {
  username: String,
  password: String,
  email: Option<String>,
  display_name: Option<String>,
}

fn default_headers(state: &AuthApiState) -> Result<HeaderMap, String> {
  let mut headers = HeaderMap::new();
  headers.insert(CONTENT_TYPE, HeaderValue::from_static("application/json"));
  headers.insert(USER_AGENT, HeaderValue::from_str(&format!("CottonDesktop/{}", state.app_version)).map_err(|err| err.to_string())?);
  headers.insert("x-device-name", HeaderValue::from_static("Cotton Desktop"));
  headers.insert("x-device-platform", HeaderValue::from_static(std::env::consts::OS));
  headers.insert("x-app-version", HeaderValue::from_str(&state.app_version).map_err(|err| err.to_string())?);
  Ok(headers)
}

fn auth_headers(state: &AuthApiState, token: &str) -> Result<HeaderMap, String> {
  let mut headers = default_headers(state)?;
  let auth_value = format!("Bearer {}", token.trim());
  headers.insert(
    AUTHORIZATION,
    HeaderValue::from_str(&auth_value).map_err(|err| format!("invalid auth header: {err}"))?,
  );
  Ok(headers)
}

async fn parse_json_response<T: for<'de> Deserialize<'de>>(response: reqwest::Response) -> Result<T, String> {
  let status = response.status();
  if status.is_success() {
    return response.json::<T>().await.map_err(|err| err.to_string());
  }

  let fallback = format!("request failed with status {}", status.as_u16());
  match response.json::<ApiErrorPayload>().await {
    Ok(payload) => Err(
      payload
        .message
        .or(payload.error)
        .filter(|value| !value.trim().is_empty())
        .unwrap_or(fallback),
    ),
    Err(_) => Err(fallback),
  }
}

async fn request_json_value(
  _client: &reqwest::Client,
  request: reqwest::RequestBuilder,
) -> Result<serde_json::Value, String> {
  let response = request.send().await.map_err(|err| err.to_string())?;
  parse_json_response::<serde_json::Value>(response).await
}

fn empty_snapshot() -> serde_json::Value {
  serde_json::json!({})
}

fn migrate_snapshot_value(raw: serde_json::Value) -> serde_json::Value {
  match raw {
    serde_json::Value::Object(mut object) => {
      if let Some(payload) = object.remove("payload") {
        if object
          .get("version")
          .and_then(serde_json::Value::as_u64)
          .is_some()
        {
          return payload;
        }
      }

      serde_json::Value::Object(object)
    }
    _ => empty_snapshot(),
  }
}

fn load_snapshot_from_disk(path: &PathBuf) -> serde_json::Value {
  std::fs::read_to_string(path)
    .ok()
    .and_then(|content| serde_json::from_str::<serde_json::Value>(&content).ok())
    .map(migrate_snapshot_value)
    .unwrap_or_else(empty_snapshot)
}

fn save_snapshot_to_disk(path: &PathBuf, snapshot: &serde_json::Value) -> Result<(), String> {
  if let Some(parent) = path.parent() {
    std::fs::create_dir_all(parent).map_err(|err| err.to_string())?;
  }

  std::fs::write(
    path,
    serde_json::to_vec_pretty(&serde_json::json!({
      "version": SNAPSHOT_SCHEMA_VERSION,
      "payload": snapshot,
    }))
    .map_err(|err| err.to_string())?,
  )
  .map_err(|err| err.to_string())
}

#[tauri::command]
async fn auth_login(state: tauri::State<'_, AuthApiState>, payload: AuthCommandPayload) -> Result<AuthResponse, String> {
  let response = state
    .client
    .post(format!("{}/auth/login", state.api_base_url))
    .headers(default_headers(&state)?)
    .json(&LoginRequest {
      username: payload.username.trim(),
      password: &payload.password,
    })
    .send()
    .await
    .map_err(|err| err.to_string())?;

  parse_json_response(response).await
}

#[tauri::command]
async fn auth_register(state: tauri::State<'_, AuthApiState>, payload: AuthCommandPayload) -> Result<AuthResponse, String> {
  let display_name = payload.display_name.as_deref().map(str::trim).filter(|value| !value.is_empty());
  let response = state
    .client
    .post(format!("{}/auth/register", state.api_base_url))
    .headers(default_headers(&state)?)
    .json(&RegisterRequest {
      username: payload.username.trim(),
      email: payload.email.as_deref().unwrap_or_default().trim(),
      password: &payload.password,
      display_name,
    })
    .send()
    .await
    .map_err(|err| err.to_string())?;

  parse_json_response(response).await
}

#[tauri::command]
async fn auth_refresh(state: tauri::State<'_, AuthApiState>, refresh_token: String) -> Result<AuthResponse, String> {
  let response = state
    .client
    .post(format!("{}/auth/refresh", state.api_base_url))
    .headers(default_headers(&state)?)
    .json(&RefreshTokenRequest {
      refresh_token: refresh_token.trim(),
    })
    .send()
    .await
    .map_err(|err| err.to_string())?;

  parse_json_response(response).await
}

#[tauri::command]
async fn auth_logout(state: tauri::State<'_, AuthApiState>, token: String) -> Result<SessionMutationResponse, String> {
  let response = state
    .client
    .post(format!("{}/auth/logout", state.api_base_url))
    .headers(auth_headers(&state, token.trim())?)
    .send()
    .await
    .map_err(|err| err.to_string())?;

  parse_json_response(response).await
}

#[tauri::command]
async fn auth_list_sessions(state: tauri::State<'_, AuthApiState>, token: String) -> Result<Vec<UserSessionSummary>, String> {
  let response = state
    .client
    .get(format!("{}/auth/sessions", state.api_base_url))
    .headers(auth_headers(&state, token.trim())?)
    .send()
    .await
    .map_err(|err| err.to_string())?;

  parse_json_response(response).await
}

#[tauri::command]
async fn auth_revoke_session(
  state: tauri::State<'_, AuthApiState>,
  token: String,
  session_id: String,
) -> Result<SessionMutationResponse, String> {
  let response = state
    .client
    .post(format!("{}/auth/sessions", state.api_base_url))
    .headers(auth_headers(&state, token.trim())?)
    .json(&RevokeSessionRequest {
      session_id: session_id.trim(),
    })
    .send()
    .await
    .map_err(|err| err.to_string())?;

  parse_json_response(response).await
}

#[tauri::command]
async fn auth_revoke_other_sessions(
  state: tauri::State<'_, AuthApiState>,
  token: String,
) -> Result<SessionMutationResponse, String> {
  let response = state
    .client
    .post(format!("{}/auth/sessions/revoke-others", state.api_base_url))
    .headers(auth_headers(&state, token.trim())?)
    .send()
    .await
    .map_err(|err| err.to_string())?;

  parse_json_response(response).await
}
#[tauri::command]
async fn auth_get_current_user(state: tauri::State<'_, AuthApiState>, token: String) -> Result<CurrentUserResult, String> {
  let builder = state.client
    .get(format!("{}/users/me", state.api_base_url))
    .headers(auth_headers(&state, token.trim())?);

  let response = builder.send().await.map_err(|err| err.to_string())?;

  let user: User = parse_json_response(response).await?;
  Ok(CurrentUserResult { user })
}

#[tauri::command]
async fn auth_check_ready(state: tauri::State<'_, AuthApiState>) -> Result<ReadyResponse, String> {
  let response = state
    .client
    .get(format!("{}/ready", api_public_origin(&state.api_base_url)))
    .send()
    .await
    .map_err(|err| err.to_string())?;

  parse_json_response(response).await
}

#[tauri::command]
async fn rooms_list(state: tauri::State<'_, AuthApiState>, token: String) -> Result<Vec<Room>, String> {
  let response = state
    .client
    .get(format!("{}/rooms", state.api_base_url))
    .headers(auth_headers(&state, token.trim())?)
    .send()
    .await
    .map_err(|err| err.to_string())?;

  parse_json_response(response).await
}

#[tauri::command]
async fn rooms_search(
  state: tauri::State<'_, AuthApiState>,
  token: String,
  query: Option<String>,
) -> Result<serde_json::Value, String> {
  let mut url = format!("{}/rooms", state.api_base_url);
  if let Some(query) = query.as_ref().map(|value| value.trim()).filter(|value| !value.is_empty()) {
    url.push_str(&format!("?q={}", urlencoding::encode(query)));
  }
  request_json_value(
    &state.client,
    state.client.get(url).headers(auth_headers(&state, token.trim())?),
  )
  .await
}

#[tauri::command]
async fn room_get(state: tauri::State<'_, AuthApiState>, token: String, room_id: String) -> Result<serde_json::Value, String> {
  request_json_value(
    &state.client,
    state
      .client
      .get(format!("{}/rooms/{}", state.api_base_url, room_id.trim()))
      .headers(auth_headers(&state, token.trim())?),
  )
  .await
}

#[tauri::command]
async fn room_create(
  state: tauri::State<'_, AuthApiState>,
  token: String,
  payload: serde_json::Value,
  idempotency_key: Option<String>,
) -> Result<serde_json::Value, String> {
  let mut headers = auth_headers(&state, token.trim())?;
  if let Some(key) = idempotency_key.as_ref().filter(|value| !value.trim().is_empty()) {
    headers.insert("x-idempotency-key", HeaderValue::from_str(key.trim()).map_err(|err| err.to_string())?);
  }
  request_json_value(
    &state.client,
    state
      .client
      .post(format!("{}/rooms", state.api_base_url))
      .headers(headers)
      .json(&payload),
  )
  .await
}

#[tauri::command]
async fn room_create_direct(
  state: tauri::State<'_, AuthApiState>,
  token: String,
  user_id: String,
  idempotency_key: Option<String>,
) -> Result<serde_json::Value, String> {
  let mut headers = auth_headers(&state, token.trim())?;
  if let Some(key) = idempotency_key.as_ref().filter(|value| !value.trim().is_empty()) {
    headers.insert("x-idempotency-key", HeaderValue::from_str(key.trim()).map_err(|err| err.to_string())?);
  }
  request_json_value(
    &state.client,
    state
      .client
      .post(format!("{}/rooms/direct", state.api_base_url))
      .headers(headers)
      .json(&serde_json::json!({ "user_id": user_id.trim() })),
  )
  .await
}

#[tauri::command]
async fn room_update(
  state: tauri::State<'_, AuthApiState>,
  token: String,
  room_id: String,
  payload: serde_json::Value,
  idempotency_key: Option<String>,
) -> Result<serde_json::Value, String> {
  let mut headers = auth_headers(&state, token.trim())?;
  if let Some(key) = idempotency_key.as_ref().filter(|value| !value.trim().is_empty()) {
    headers.insert("x-idempotency-key", HeaderValue::from_str(key.trim()).map_err(|err| err.to_string())?);
  }
  request_json_value(
    &state.client,
    state
      .client
      .patch(format!("{}/rooms/{}", state.api_base_url, room_id.trim()))
      .headers(headers)
      .json(&payload),
  )
  .await
}

#[tauri::command]
async fn room_delete(state: tauri::State<'_, AuthApiState>, token: String, room_id: String) -> Result<serde_json::Value, String> {
  request_json_value(
    &state.client,
    state
      .client
      .delete(format!("{}/rooms/{}", state.api_base_url, room_id.trim()))
      .headers(auth_headers(&state, token.trim())?),
  )
  .await
}

#[tauri::command]
async fn room_set_pinned(
  state: tauri::State<'_, AuthApiState>,
  token: String,
  room_id: String,
  pinned: bool,
) -> Result<serde_json::Value, String> {
  request_json_value(
    &state.client,
    state
      .client
      .patch(format!("{}/rooms/{}/pin", state.api_base_url, room_id.trim()))
      .headers(auth_headers(&state, token.trim())?)
      .json(&serde_json::json!({ "pinned": pinned })),
  )
  .await
}

#[tauri::command]
async fn room_add_members(
  state: tauri::State<'_, AuthApiState>,
  token: String,
  room_id: String,
  member_ids: Vec<String>,
  idempotency_key: Option<String>,
) -> Result<serde_json::Value, String> {
  let mut headers = auth_headers(&state, token.trim())?;
  if let Some(key) = idempotency_key.as_ref().filter(|value| !value.trim().is_empty()) {
    headers.insert("x-idempotency-key", HeaderValue::from_str(key.trim()).map_err(|err| err.to_string())?);
  }
  request_json_value(
    &state.client,
    state
      .client
      .post(format!("{}/rooms/{}/members", state.api_base_url, room_id.trim()))
      .headers(headers)
      .json(&serde_json::json!({ "member_ids": member_ids })),
  )
  .await
}

#[tauri::command]
async fn messages_list(
  state: tauri::State<'_, AuthApiState>,
  token: String,
  room_id: String,
  query: Option<String>,
) -> Result<serde_json::Value, String> {
  let suffix = query.unwrap_or_default();
  request_json_value(
    &state.client,
    state
      .client
      .get(format!("{}/messages/{}{}", state.api_base_url, room_id.trim(), suffix))
      .headers(auth_headers(&state, token.trim())?),
  )
  .await
}

#[tauri::command]
async fn messages_search(
  state: tauri::State<'_, AuthApiState>,
  token: String,
  room_id: String,
  q: String,
  limit: i64,
) -> Result<serde_json::Value, String> {
  request_json_value(
    &state.client,
    state
      .client
      .get(format!(
        "{}/messages/{}/search?q={}&limit={}",
        state.api_base_url,
        room_id.trim(),
        urlencoding::encode(q.trim()),
        limit
      ))
      .headers(auth_headers(&state, token.trim())?),
  )
  .await
}

#[tauri::command]
async fn message_context(
  state: tauri::State<'_, AuthApiState>,
  token: String,
  room_id: String,
  message_id: String,
  before: i64,
  after: i64,
) -> Result<serde_json::Value, String> {
  request_json_value(
    &state.client,
    state
      .client
      .get(format!(
        "{}/messages/{}/context/{}?before={}&after={}",
        state.api_base_url,
        room_id.trim(),
        message_id.trim(),
        before,
        after
      ))
      .headers(auth_headers(&state, token.trim())?),
  )
  .await
}

#[tauri::command]
async fn thread_messages(
  state: tauri::State<'_, AuthApiState>,
  token: String,
  room_id: String,
  thread_root_message_id: String,
  query: Option<String>,
) -> Result<serde_json::Value, String> {
  let suffix = query.unwrap_or_default();
  request_json_value(
    &state.client,
    state
      .client
      .get(format!(
        "{}/messages/{}/threads/{}{}",
        state.api_base_url,
        room_id.trim(),
        thread_root_message_id.trim(),
        suffix
      ))
      .headers(auth_headers(&state, token.trim())?),
  )
  .await
}

#[tauri::command]
async fn message_send(
  state: tauri::State<'_, AuthApiState>,
  token: String,
  room_id: String,
  payload: serde_json::Value,
  idempotency_key: Option<String>,
) -> Result<serde_json::Value, String> {
  let mut headers = auth_headers(&state, token.trim())?;
  if let Some(key) = idempotency_key.as_ref().filter(|value| !value.trim().is_empty()) {
    headers.insert("x-idempotency-key", HeaderValue::from_str(key.trim()).map_err(|err| err.to_string())?);
  }
  request_json_value(
    &state.client,
    state
      .client
      .post(format!("{}/messages/{}", state.api_base_url, room_id.trim()))
      .headers(headers)
      .json(&payload),
  )
  .await
}

#[tauri::command]
async fn message_update(
  state: tauri::State<'_, AuthApiState>,
  token: String,
  room_id: String,
  message_id: String,
  payload: serde_json::Value,
) -> Result<serde_json::Value, String> {
  request_json_value(
    &state.client,
    state
      .client
      .patch(format!("{}/messages/{}/{}", state.api_base_url, room_id.trim(), message_id.trim()))
      .headers(auth_headers(&state, token.trim())?)
      .json(&payload),
  )
  .await
}

#[tauri::command]
async fn message_delete(
  state: tauri::State<'_, AuthApiState>,
  token: String,
  room_id: String,
  message_id: String,
) -> Result<serde_json::Value, String> {
  request_json_value(
    &state.client,
    state
      .client
      .delete(format!("{}/messages/{}/{}", state.api_base_url, room_id.trim(), message_id.trim()))
      .headers(auth_headers(&state, token.trim())?),
  )
  .await
}

#[tauri::command]
async fn messages_mark_delivered(
  state: tauri::State<'_, AuthApiState>,
  token: String,
  room_id: String,
  message_ids: Vec<String>,
  idempotency_key: Option<String>,
) -> Result<serde_json::Value, String> {
  let mut headers = auth_headers(&state, token.trim())?;
  if let Some(key) = idempotency_key.as_ref().filter(|value| !value.trim().is_empty()) {
    headers.insert("x-idempotency-key", HeaderValue::from_str(key.trim()).map_err(|err| err.to_string())?);
  }
  request_json_value(
    &state.client,
    state
      .client
      .post(format!("{}/messages/{}/receipts/delivered", state.api_base_url, room_id.trim()))
      .headers(headers)
      .json(&serde_json::json!({ "message_ids": message_ids })),
  )
  .await
}

#[tauri::command]
async fn messages_mark_read(
  state: tauri::State<'_, AuthApiState>,
  token: String,
  room_id: String,
  message_ids: Vec<String>,
  idempotency_key: Option<String>,
) -> Result<serde_json::Value, String> {
  let mut headers = auth_headers(&state, token.trim())?;
  if let Some(key) = idempotency_key.as_ref().filter(|value| !value.trim().is_empty()) {
    headers.insert("x-idempotency-key", HeaderValue::from_str(key.trim()).map_err(|err| err.to_string())?);
  }
  request_json_value(
    &state.client,
    state
      .client
      .post(format!("{}/messages/{}/receipts/read", state.api_base_url, room_id.trim()))
      .headers(headers)
      .json(&serde_json::json!({ "message_ids": message_ids })),
  )
  .await
}

#[tauri::command]
async fn users_search(
  state: tauri::State<'_, AuthApiState>,
  token: String,
  query: Option<String>,
) -> Result<serde_json::Value, String> {
  let mut url = format!("{}/users", state.api_base_url);
  if let Some(query) = query.as_ref().map(|value| value.trim()).filter(|value| !value.is_empty()) {
    url.push_str(&format!("?q={}", urlencoding::encode(query)));
  }
  request_json_value(
    &state.client,
    state.client.get(url).headers(auth_headers(&state, token.trim())?),
  )
  .await
}

#[tauri::command]
async fn user_get(
  state: tauri::State<'_, AuthApiState>,
  token: String,
  user_id: String,
) -> Result<serde_json::Value, String> {
  request_json_value(
    &state.client,
    state
      .client
      .get(format!("{}/users/{}", state.api_base_url, user_id.trim()))
      .headers(auth_headers(&state, token.trim())?),
  )
  .await
}

#[tauri::command]
async fn current_user_update(
  state: tauri::State<'_, AuthApiState>,
  token: String,
  payload: serde_json::Value,
) -> Result<serde_json::Value, String> {
  request_json_value(
    &state.client,
    state
      .client
      .patch(format!("{}/users/me", state.api_base_url))
      .headers(auth_headers(&state, token.trim())?)
      .json(&payload),
  )
  .await
}

#[tauri::command]
async fn user_profile_media(
  state: tauri::State<'_, AuthApiState>,
  token: String,
  user_id: String,
) -> Result<serde_json::Value, String> {
  request_json_value(
    &state.client,
    state
      .client
      .get(format!("{}/users/{}/media", state.api_base_url, user_id.trim()))
      .headers(auth_headers(&state, token.trim())?),
  )
  .await
}

#[tauri::command]
async fn state_get_snapshot(state: tauri::State<'_, AppRuntimeState>) -> Result<serde_json::Value, String> {
  Ok(state.snapshot.lock().await.clone())
}

#[tauri::command]
async fn state_set_snapshot(state: tauri::State<'_, AppRuntimeState>, snapshot: serde_json::Value) -> Result<(), String> {
  save_snapshot_to_disk(&state.snapshot_path, &snapshot)?;
  let mut guard = state.snapshot.lock().await;
  *guard = snapshot;
  Ok(())
}

#[tauri::command]
async fn upload_begin(
  state: tauri::State<'_, AppRuntimeState>,
  file_name: String,
  mime_type: String,
) -> Result<UploadSessionResult, String> {
  let session_id = uuid::Uuid::new_v4().to_string();
  let mut uploads = state.uploads.lock().await;
  uploads.insert(
    session_id.clone(),
    PendingUpload {
      file_name,
      mime_type,
      bytes: Vec::new(),
    },
  );
  Ok(UploadSessionResult { session_id })
}

#[tauri::command]
async fn upload_append_chunk(
  state: tauri::State<'_, AppRuntimeState>,
  session_id: String,
  chunk: Vec<u8>,
) -> Result<(), String> {
  let mut uploads = state.uploads.lock().await;
  let next_size = uploads
    .get(session_id.trim())
    .map(|upload| upload.bytes.len().saturating_add(chunk.len()))
    .ok_or_else(|| "upload session not found".to_string())?;
  if next_size > MAX_PENDING_UPLOAD_BYTES {
    uploads.remove(session_id.trim());
    return Err("upload exceeds desktop buffer limit".to_string());
  }
  let upload = uploads.get_mut(session_id.trim()).ok_or_else(|| "upload session not found".to_string())?;
  upload.bytes.extend_from_slice(&chunk);
  Ok(())
}

#[tauri::command]
async fn upload_commit_message_attachment(
  app_state: tauri::State<'_, AppRuntimeState>,
  auth_state: tauri::State<'_, AuthApiState>,
  token: String,
  room_id: String,
  session_id: String,
  kind: Option<String>,
) -> Result<serde_json::Value, String> {
  let upload = {
    let uploads = app_state.uploads.lock().await;
    uploads
      .get(session_id.trim())
      .cloned()
      .ok_or_else(|| "upload session not found".to_string())?
  };

  let part = reqwest::multipart::Part::bytes(upload.bytes)
    .file_name(upload.file_name.clone())
    .mime_str(&upload.mime_type)
    .map_err(|err| err.to_string())?;
  let mut form = reqwest::multipart::Form::new().part("file", part);
  if let Some(kind) = kind.as_ref().filter(|value| !value.trim().is_empty()) {
    form = form.text("kind", kind.trim().to_string());
  }
  let response = request_json_value(
    &auth_state.client,
    auth_state
      .client
      .post(format!("{}/messages/{}/attachments", auth_state.api_base_url, room_id.trim()))
      .headers(auth_headers(&auth_state, token.trim())?)
      .multipart(form),
  )
  .await?;

  {
    let mut uploads = app_state.uploads.lock().await;
    uploads.remove(session_id.trim());
  }

  Ok(response)
}

#[tauri::command]
async fn upload_commit_avatar(
  app_state: tauri::State<'_, AppRuntimeState>,
  auth_state: tauri::State<'_, AuthApiState>,
  token: String,
  session_id: String,
) -> Result<serde_json::Value, String> {
  let upload = {
    let uploads = app_state.uploads.lock().await;
    uploads
      .get(session_id.trim())
      .cloned()
      .ok_or_else(|| "upload session not found".to_string())?
  };

  let part = reqwest::multipart::Part::bytes(upload.bytes)
    .file_name(upload.file_name.clone())
    .mime_str(&upload.mime_type)
    .map_err(|err| err.to_string())?;
  let form = reqwest::multipart::Form::new().part("avatar", part);
  let response = request_json_value(
    &auth_state.client,
    auth_state
      .client
      .post(format!("{}/users/me/avatar", auth_state.api_base_url))
      .headers(auth_headers(&auth_state, token.trim())?)
      .multipart(form),
  )
  .await?;

  {
    let mut uploads = app_state.uploads.lock().await;
    uploads.remove(session_id.trim());
  }

  Ok(response)
}

#[tauri::command]
async fn livekit_create_token(
  state: tauri::State<'_, AuthApiState>,
  token: String,
  room_id: String,
) -> Result<serde_json::Value, String> {
  request_json_value(
    &state.client,
    state
      .client
      .post(format!("{}/livekit/rooms/{}/token", state.api_base_url, room_id.trim()))
      .headers(auth_headers(&state, token.trim())?),
  )
  .await
}

fn ws_base_url(api_base_url: &str) -> String {
  api_base_url
    .replace("https://", "wss://")
    .replace("http://", "ws://")
    .replace("/api/v1", "/ws")
}

fn api_public_origin(api_base_url: &str) -> String {
  let trimmed = api_base_url.trim_end_matches('/');
  if let Some(prefix) = trimmed.strip_suffix("/api/v1") {
    prefix.to_string()
  } else {
    trimmed.to_string()
  }
}

fn embedded_api_base_url() -> Option<&'static str> {
  option_env!("VITE_API_BASE_URL").or(option_env!("COTTON_API_BASE_URL"))
}

fn embedded_ws_base_url() -> Option<&'static str> {
  option_env!("VITE_WS_BASE_URL").or(option_env!("COTTON_WS_BASE_URL"))
}

fn normalize_profile(raw: &str) -> &'static str {
  match raw.trim().to_lowercase().as_str() {
    "development" | "dev" | "local" => "development",
    "staging" | "stage" => "staging",
    "production" | "prod" => "production",
    _ => "production",
  }
}

fn normalize_api_base_url(raw: &str) -> String {
  let trimmed = raw.trim().trim_end_matches('/');
  if trimmed.is_empty() {
    return DEFAULT_PROD_API_BASE_URL.to_string();
  }
  if trimmed.ends_with("/api/v1") {
    trimmed.to_string()
  } else {
    format!("{trimmed}/api/v1")
  }
}

fn env_value(keys: &[&str]) -> Option<String> {
  keys
    .iter()
    .find_map(|key| std::env::var(key).ok().filter(|value| !value.trim().is_empty()))
}

fn default_api_base_url_for_profile(profile: &str) -> &'static str {
  match profile {
    "development" => DEFAULT_DEV_API_BASE_URL,
    "staging" => DEFAULT_STAGE_API_BASE_URL,
    _ => DEFAULT_PROD_API_BASE_URL,
  }
}

fn resolve_runtime_profile() -> String {
  let from_runtime = env_value(&["COTTON_ENV_PROFILE", "VITE_COTTON_ENV_PROFILE", "APP_ENV"]);
  let from_embed = option_env!("VITE_COTTON_ENV_PROFILE").map(str::to_string);
  let fallback = if cfg!(debug_assertions) {
    "development".to_string()
  } else {
    "production".to_string()
  };

  normalize_profile(
    &(from_runtime
      .or(from_embed)
      .unwrap_or(fallback)),
  )
  .to_string()
}

fn resolve_api_base_url(profile: &str) -> String {
  let profile_key = match profile {
    "development" => "DEV",
    "staging" => "STAGE",
    _ => "PROD",
  };
  let dynamic_key = format!("COTTON_{profile_key}_API_BASE_URL");
  let vite_dynamic_key = format!("VITE_{profile_key}_API_BASE_URL");
  let default = default_api_base_url_for_profile(profile);

  if let Some(value) = env_value(&[
    "COTTON_API_BASE_URL",
    "VITE_API_BASE_URL",
    dynamic_key.as_str(),
    vite_dynamic_key.as_str(),
  ]) {
    return normalize_api_base_url(&value);
  }

  if let Some(value) = embedded_api_base_url() {
    return normalize_api_base_url(value);
  }

  normalize_api_base_url(&default.to_string())
}

fn resolve_ws_base_url(profile: &str, api_base_url: &str) -> String {
  let profile_key = match profile {
    "development" => "DEV",
    "staging" => "STAGE",
    _ => "PROD",
  };
  let dynamic_key = format!("COTTON_{profile_key}_WS_BASE_URL");
  let vite_dynamic_key = format!("VITE_{profile_key}_WS_BASE_URL");

  if let Some(value) = env_value(&[
    "COTTON_WS_BASE_URL",
    "VITE_WS_BASE_URL",
    dynamic_key.as_str(),
    vite_dynamic_key.as_str(),
  ]) {
    return value.trim().to_string();
  }

  if let Some(value) = embedded_ws_base_url() {
    return value.trim().to_string();
  }

  ws_base_url(api_base_url)
}

async fn emit_status(app: &tauri::AppHandle, status: &str, reason: Option<String>) {
  let _ = app.emit(
    REALTIME_STATUS_NAME,
    RealtimeStatusPayload {
      status: status.to_string(),
      reason,
    },
  );
}

async fn notify_message_action(app: &tauri::AppHandle, title: &str, body: &str) {
  let _ = app.notification().builder()
    .title(title)
    .body(body)
    .show();
}

async fn stop_realtime_bridge(realtime_state: &RealtimeState) {
  let mut guard = realtime_state.connection.lock().await;
  if let Some(bridge) = guard.take() {
    bridge.runner.abort();
  }
}

#[tauri::command]
async fn realtime_connect(
  app: tauri::AppHandle,
  auth_state: tauri::State<'_, AuthApiState>,
  realtime_state: tauri::State<'_, RealtimeState>,
  token: String,
) -> Result<(), String> {
  stop_realtime_bridge(&realtime_state).await;

  let ws_url = format!("{}?token={}", auth_state.ws_base_url, urlencoding::encode(token.trim()));
  emit_status(&app, "connecting", None).await;

  let (socket, _) = connect_async(&ws_url).await.map_err(|err| err.to_string())?;
  let (mut writer, mut reader) = socket.split();
  let (tx, mut rx) = mpsc::unbounded_channel::<String>();

  let bridge_id = realtime_state.next_bridge_id.fetch_add(1, Ordering::Relaxed);
  let app_loop = app.clone();
  let cleanup_state: RealtimeState = (*realtime_state).clone();
  let runner = tauri::async_runtime::spawn(async move {
    emit_status(&app_loop, "connected", None).await;
    loop {
      tokio::select! {
        outbound = rx.recv() => {
          match outbound {
            Some(payload) => {
              if writer.send(Message::Text(payload.into())).await.is_err() {
                emit_status(&app_loop, "degraded", Some("send_failed".to_string())).await;
                break;
              }
            }
            None => {
              emit_status(&app_loop, "reconnecting", Some("channel_closed".to_string())).await;
              break;
            }
          }
        }
        inbound = reader.next() => {
          match inbound {
            None => {
              emit_status(&app_loop, "reconnecting", Some("stream_ended".to_string())).await;
              break;
            }
            Some(Ok(Message::Text(text))) => {
              let _ = app_loop.emit(REALTIME_EVENT_NAME, text.to_string());
              let _ = notify_message_action(&app_loop, "Cotton", "New realtime event received").await;
            }
            Some(Ok(Message::Close(_))) => {
              emit_status(&app_loop, "reconnecting", Some("closed".to_string())).await;
              break;
            }
            Some(Ok(_)) => {}
            Some(Err(err)) => {
              emit_status(&app_loop, "degraded", Some(err.to_string())).await;
              break;
            }
          }
        }
      }
    }

    let _ = writer.close().await;

    let mut guard = cleanup_state.connection.lock().await;
    if let Some(active) = guard.as_ref() {
      if active.id == bridge_id {
        *guard = None;
      }
    }
  });

  let mut guard = realtime_state.connection.lock().await;
  *guard = Some(RealtimeBridge {
    id: bridge_id,
    outbound: tx,
    runner,
  });

  Ok(())
}

#[tauri::command]
async fn realtime_send(realtime_state: tauri::State<'_, RealtimeState>, payload: String) -> Result<(), String> {
  let guard = realtime_state.connection.lock().await;
  let bridge = guard.as_ref().ok_or_else(|| "realtime is not connected".to_string())?;
  bridge
    .outbound
    .send(payload)
    .map_err(|_| "realtime send failed".to_string())
}

#[tauri::command]
async fn realtime_disconnect(realtime_state: tauri::State<'_, RealtimeState>) -> Result<(), String> {
  stop_realtime_bridge(&realtime_state).await;
  Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  let app_version = env!("CARGO_PKG_VERSION").to_string();
  let profile = resolve_runtime_profile();
  let api_base_url = resolve_api_base_url(&profile);
  let ws_base_url = resolve_ws_base_url(&profile, &api_base_url);
  let snapshot_path = dirs::data_local_dir()
    .unwrap_or_else(std::env::temp_dir)
    .join("cotton-desktop")
    .join("desktop-state.json");
  let initial_snapshot = load_snapshot_from_disk(&snapshot_path);
  let auth_state = AuthApiState {
    client: match reqwest::Client::builder()
      .connect_timeout(Duration::from_secs(8))
      .timeout(Duration::from_secs(25))
      .tcp_keepalive(Duration::from_secs(30))
      .build()
    {
      Ok(client) => client,
      Err(err) => {
        log::error!("failed to build reqwest client: {err}");
        return;
      }
    },
    api_base_url,
    ws_base_url,
    app_version,
  };

  let _ = tauri::Builder::default()
    .manage(auth_state)
    .manage(RealtimeState {
      next_bridge_id: Arc::new(AtomicU64::new(0)),
      connection: Arc::new(Mutex::new(None)),
    })
    .manage(AppRuntimeState {
      snapshot: Arc::new(Mutex::new(initial_snapshot)),
      snapshot_path,
      uploads: Arc::new(Mutex::new(HashMap::new())),
    })
    .plugin(tauri_plugin_http::init())
    .invoke_handler(tauri::generate_handler![
      auth_login,
      auth_register,
      auth_refresh,
      auth_logout,
      auth_list_sessions,
      auth_revoke_session,
      auth_revoke_other_sessions,
      auth_get_current_user,
      auth_check_ready,
      rooms_list,
      rooms_search,
      room_get,
      room_create,
      room_create_direct,
      room_update,
      room_delete,
      room_set_pinned,
      room_add_members,
      messages_list,
      messages_search,
      message_context,
      thread_messages,
      message_send,
      message_update,
      message_delete,
      messages_mark_delivered,
      messages_mark_read,
      users_search,
      user_get,
      current_user_update,
      user_profile_media,
      state_get_snapshot,
      state_set_snapshot,
      upload_begin,
      upload_append_chunk,
      upload_commit_message_attachment,
      upload_commit_avatar,
      livekit_create_token,
      realtime_connect,
      realtime_send,
      realtime_disconnect
    ])
    .setup(|app| {
      if cfg!(debug_assertions) {
        app.handle().plugin(
          tauri_plugin_log::Builder::default()
            .level(log::LevelFilter::Info)
            .build(),
        )?;
      }

      Ok(())
    })
    .run(tauri::generate_context!());
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn migrates_legacy_snapshot_object_as_payload() {
    let migrated = migrate_snapshot_value(serde_json::json!({
      "token": "abc",
      "theme": "dark"
    }));

    assert_eq!(migrated["token"], "abc");
    assert_eq!(migrated["theme"], "dark");
  }

  #[test]
  fn unwraps_versioned_snapshot_payload() {
    let migrated = migrate_snapshot_value(serde_json::json!({
      "version": 1,
      "payload": {
        "language": "ru"
      }
    }));

    assert_eq!(migrated, serde_json::json!({ "language": "ru" }));
  }

  #[test]
  fn invalid_snapshot_falls_back_to_empty_object() {
    let migrated = migrate_snapshot_value(serde_json::json!(["unexpected"]));
    assert_eq!(migrated, serde_json::json!({}));
  }

  #[test]
  fn api_public_origin_strips_versioned_path() {
    assert_eq!(
      api_public_origin("http://127.0.0.1:8008/api/v1"),
      "http://127.0.0.1:8008"
    );
    assert_eq!(
      api_public_origin("https://example.com/api/v1/"),
      "https://example.com"
    );
  }
}
