use axum::{
    extract::{Path, State},
    http::HeaderMap,
    routing::{get, post},
    Json, Router,
};
use sha2::{Digest, Sha256};
use uuid::Uuid;

use crate::{
    auth::{create_token, hash_password, verify_password, AuthSession},
    error::{AppError, Result},
    models::{
        AuthResponse, LoginRequest, RefreshTokenRequest, RegisterRequest, RevokeSessionRequest,
        SessionMutationResponse, User, UserPasskeySummary, UserSession, UserSessionSummary,
    },
    AppState,
};

async fn audit_auth_failure(
    state: &AppState,
    headers: &HeaderMap,
    event_type: &'static str,
    username: Option<&str>,
    email: Option<&str>,
    reason: &str,
) {
    let _ = crate::db::insert_audit_log(
        &state.db,
        None,
        None,
        event_type,
        resolve_ip(headers).as_deref(),
        resolve_user_agent(headers).as_deref(),
        serde_json::json!({
            "username": username,
            "email": email,
            "reason": reason,
        }),
    )
    .await;
}

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/register", post(register))
        .route("/login", post(login))
        .route("/passkeys", get(list_passkeys))
        .route("/refresh", post(refresh))
        .route("/sessions", get(list_sessions).post(revoke_session))
        .route("/sessions/revoke-others", post(revoke_other_sessions))
        .route("/logout", post(logout))
        .route("/sessions/{session_id}", axum::routing::delete(revoke_session_by_path))
}

fn resolve_ip(headers: &HeaderMap) -> Option<String> {
    headers
        .get("x-forwarded-for")
        .and_then(|value| value.to_str().ok())
        .and_then(|value| value.split(',').next())
        .or_else(|| headers.get("x-real-ip").and_then(|value| value.to_str().ok()))
        .or_else(|| headers.get("x-client-ip").and_then(|value| value.to_str().ok()))
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(ToOwned::to_owned)
}

fn resolve_user_agent(headers: &HeaderMap) -> Option<String> {
    headers
        .get(axum::http::header::USER_AGENT)
        .and_then(|value| value.to_str().ok())
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(ToOwned::to_owned)
}

fn resolve_device_name(headers: &HeaderMap) -> String {
    headers
        .get("x-device-name")
        .and_then(|value| value.to_str().ok())
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .unwrap_or("Unknown device")
        .chars()
        .take(160)
        .collect()
}

fn resolve_platform(headers: &HeaderMap) -> Option<String> {
    headers
        .get("x-device-platform")
        .and_then(|value| value.to_str().ok())
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(|value| value.chars().take(120).collect())
}

fn resolve_app_version(headers: &HeaderMap) -> Option<String> {
    headers
        .get("x-app-version")
        .and_then(|value| value.to_str().ok())
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(|value| value.chars().take(64).collect())
}

fn is_valid_email(email: &str) -> bool {
    let mut parts = email.split('@');
    let local = parts.next().unwrap_or_default();
    let domain = parts.next().unwrap_or_default();
    local.len() <= 64
        && !local.is_empty()
        && !domain.is_empty()
        && parts.next().is_none()
        && domain.contains('.')
        && !domain.starts_with('.')
        && !domain.ends_with('.')
}

fn hash_refresh_token(token: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(token.as_bytes());
    let digest = hasher.finalize();
    digest.iter().map(|byte| format!("{byte:02x}")).collect()
}

fn generate_refresh_token() -> String {
    format!("{}.{}", Uuid::new_v4().simple(), Uuid::new_v4().simple())
}

fn session_summary(session: UserSession, current_session_id: Option<Uuid>) -> UserSessionSummary {
    UserSessionSummary {
        id: session.id,
        device_name: session.device_name,
        platform: session.platform,
        app_version: session.app_version,
        ip_address: session.ip_address,
        current: current_session_id.is_some_and(|value| value == session.id),
        created_at: session.created_at,
        last_used_at: session.last_used_at,
        expires_at: session.expires_at,
    }
}

async fn create_session_and_tokens(
    state: &AppState,
    user: &User,
    headers: &HeaderMap,
) -> Result<(String, String, UserSessionSummary)> {
    let session_id = Uuid::new_v4();
    let refresh_token = generate_refresh_token();
    let refresh_token_hash = hash_refresh_token(&refresh_token);
    let expires_at = chrono::Utc::now()
        .checked_add_signed(chrono::Duration::days(state.config.refresh_token_ttl_days))
        .ok_or(AppError::Internal)?;

    let session = sqlx::query_as::<_, UserSession>(
        r#"
        INSERT INTO user_sessions (
            id, user_id, device_name, platform, app_version, ip_address, user_agent,
            refresh_token_hash, expires_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        RETURNING *
        "#,
    )
    .bind(session_id)
    .bind(user.id)
    .bind(resolve_device_name(headers))
    .bind(resolve_platform(headers))
    .bind(resolve_app_version(headers))
    .bind(resolve_ip(headers))
    .bind(resolve_user_agent(headers))
    .bind(refresh_token_hash)
    .bind(expires_at)
    .fetch_one(&state.db)
    .await?;

    let token = create_token(user.id, session.id, &state.config)?;
    Ok((token, refresh_token, session_summary(session, Some(session_id))))
}

async fn throttle_auth_actor(
    state: &AppState,
    headers: &HeaderMap,
    scope: &str,
    identity: &str,
) -> Result<()> {
    let ip = resolve_ip(headers).unwrap_or_else(|| "unknown".to_string());
    let actor = format!("{scope}:{ip}:{}", identity.to_lowercase());
    let allowed = state
        .rate_limiter
        .allow(
            &actor,
            "auth-identity",
            state.config.auth_identity_rate_limit_per_minute,
            std::time::Duration::from_secs(60),
        )
        .await;
    if !allowed {
        return Err(AppError::RateLimited("Too many authentication attempts".to_string()));
    }
    Ok(())
}

async fn register(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(req): Json<RegisterRequest>,
) -> Result<Json<AuthResponse>> {
    let username = req.username.trim().to_lowercase();
    let email = req.email.trim().to_lowercase();
    let display_name = req.display_name.as_ref().map(|value| value.trim()).filter(|value| !value.is_empty());

    if username.len() < 3 || username.len() > 32 || !username.chars().all(|ch| ch.is_ascii_alphanumeric() || ch == '_' || ch == '-') {
        audit_auth_failure(&state, &headers, "auth.register_failed", Some(&username), Some(&email), "invalid_username").await;
        return Err(AppError::BadRequest("Username must be 3-32 chars and contain only letters, digits, '_' or '-'".to_string()));
    }

    if !is_valid_email(&email) || email.len() > 254 {
        audit_auth_failure(&state, &headers, "auth.register_failed", Some(&username), Some(&email), "invalid_email").await;
        return Err(AppError::BadRequest("Invalid email address".to_string()));
    }
    if display_name.is_some_and(|value| value.chars().count() > 80) {
        audit_auth_failure(
            &state,
            &headers,
            "auth.register_failed",
            Some(&username),
            Some(&email),
            "display_name_too_long",
        )
        .await;
        return Err(AppError::BadRequest("Display name is too long".to_string()));
    }

    throttle_auth_actor(&state, &headers, "register", &username).await?;

    if req.password.len() < state.config.auth_min_password_length {
        audit_auth_failure(
            &state,
            &headers,
            "auth.register_failed",
            Some(&username),
            Some(&email),
            "password_too_short",
        )
        .await;
        return Err(AppError::BadRequest(format!(
            "Password must be at least {} characters",
            state.config.auth_min_password_length
        )));
    }

    // Check if user exists
    let existing =
        sqlx::query_as::<_, User>("SELECT * FROM users WHERE username = $1 OR email = $2")
            .bind(&username)
            .bind(&email)
            .fetch_optional(&state.db)
            .await?;

    if existing.is_some() {
        audit_auth_failure(&state, &headers, "auth.register_failed", Some(&username), Some(&email), "user_exists").await;
        return Err(AppError::BadRequest("User already exists".to_string()));
    }

    // Hash password
    let password_hash = hash_password(&req.password)?;

    // Create user
    let user_id = Uuid::new_v4();
    let user = sqlx::query_as::<_, User>(
        r#"
        INSERT INTO users (id, username, email, password_hash, display_name)
        VALUES ($1, $2, $3, $4, $5)
        RETURNING *
        "#,
    )
    .bind(user_id)
    .bind(&username)
    .bind(&email)
    .bind(&password_hash)
    .bind(&display_name)
    .fetch_one(&state.db)
    .await?;

    // Generate token
    let (token, refresh_token, session) = create_session_and_tokens(&state, &user, &headers).await?;
    let _ = crate::db::insert_audit_log(
        &state.db,
        Some(user.id),
        Some(session.id),
        "auth.register",
        resolve_ip(&headers).as_deref(),
        resolve_user_agent(&headers).as_deref(),
        serde_json::json!({ "username": user.username, "email": user.email, "device_name": session.device_name }),
    )
    .await;
    tracing::info!(
        audit_event = "register",
        user_id = %user.id,
        username = %user.username,
        email = %user.email,
        "audit"
    );

    Ok(Json(AuthResponse { token, refresh_token, session, user }))
}

async fn login(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(req): Json<LoginRequest>,
) -> Result<Json<AuthResponse>> {
    let username = req.username.trim().to_lowercase();
    if username.len() < 3 || username.len() > 32 || !username.chars().all(|ch| ch.is_ascii_alphanumeric() || ch == '_' || ch == '-') {
        audit_auth_failure(&state, &headers, "auth.login_failed", Some(&username), None, "invalid_username").await;
        return Err(AppError::Auth("Invalid credentials".to_string()));
    }
    throttle_auth_actor(&state, &headers, "login", &username).await?;

    // Find user
    let user = sqlx::query_as::<_, User>("SELECT * FROM users WHERE username = $1")
        .bind(&username)
        .fetch_optional(&state.db)
        .await?;
    let Some(user) = user else {
        audit_auth_failure(&state, &headers, "auth.login_failed", Some(&username), None, "unknown_username").await;
        return Err(AppError::Auth("Invalid credentials".to_string()));
    };

    // Verify password
    if !verify_password(&req.password, &user.password_hash)? {
        audit_auth_failure(&state, &headers, "auth.login_failed", Some(&username), Some(&user.email), "invalid_password").await;
        return Err(AppError::Auth("Invalid credentials".to_string()));
    }

    // Generate token
    let (token, refresh_token, session) = create_session_and_tokens(&state, &user, &headers).await?;
    let _ = crate::db::insert_audit_log(
        &state.db,
        Some(user.id),
        Some(session.id),
        "auth.login",
        resolve_ip(&headers).as_deref(),
        resolve_user_agent(&headers).as_deref(),
        serde_json::json!({ "username": user.username, "device_name": session.device_name }),
    )
    .await;
    tracing::info!(
        audit_event = "login",
        user_id = %user.id,
        username = %user.username,
        "audit"
    );

    Ok(Json(AuthResponse { token, refresh_token, session, user }))
}

async fn list_passkeys(
    State(_state): State<AppState>,
    _auth: AuthSession,
) -> Result<Json<Vec<UserPasskeySummary>>> {
    Ok(Json(Vec::new()))
}

async fn refresh(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(req): Json<RefreshTokenRequest>,
) -> Result<Json<AuthResponse>> {
    if req.refresh_token.trim().is_empty() {
        audit_auth_failure(&state, &headers, "auth.refresh_failed", None, None, "missing_refresh_token").await;
        return Err(AppError::Auth("Missing refresh token".to_string()));
    }

    let refresh_hash = hash_refresh_token(req.refresh_token.trim());
    let mut tx = state.db.begin().await?;
    let session = sqlx::query_as::<_, UserSession>(
        r#"
        SELECT * FROM user_sessions
        WHERE refresh_token_hash = $1
          AND revoked_at IS NULL
          AND expires_at > NOW()
        FOR UPDATE
        "#,
    )
    .bind(refresh_hash)
    .fetch_optional(&mut *tx)
    .await?;
    let Some(session) = session else {
        audit_auth_failure(&state, &headers, "auth.refresh_failed", None, None, "invalid_or_expired_refresh_token").await;
        return Err(AppError::Auth("Refresh token is invalid or expired".to_string()));
    };

    let user = sqlx::query_as::<_, User>("SELECT * FROM users WHERE id = $1")
        .bind(session.user_id)
        .fetch_one(&mut *tx)
        .await?;

    let next_refresh_token = generate_refresh_token();
    let next_refresh_hash = hash_refresh_token(&next_refresh_token);
    let refreshed_session = sqlx::query_as::<_, UserSession>(
        r#"
        UPDATE user_sessions
        SET refresh_token_hash = $2,
            updated_at = NOW(),
            last_used_at = NOW(),
            ip_address = COALESCE($3, ip_address),
            user_agent = COALESCE($4, user_agent),
            app_version = COALESCE($5, app_version)
        WHERE id = $1
        RETURNING *
        "#,
    )
    .bind(session.id)
    .bind(next_refresh_hash)
    .bind(resolve_ip(&headers))
    .bind(resolve_user_agent(&headers))
    .bind(resolve_app_version(&headers))
    .fetch_one(&mut *tx)
    .await?;
    tx.commit().await?;

    let token = create_token(user.id, refreshed_session.id, &state.config)?;
    let summary = session_summary(refreshed_session, Some(session.id));
    let _ = crate::db::insert_audit_log(
        &state.db,
        Some(user.id),
        Some(session.id),
        "auth.refresh",
        resolve_ip(&headers).as_deref(),
        resolve_user_agent(&headers).as_deref(),
        serde_json::json!({ "device_name": summary.device_name }),
    )
    .await;

    Ok(Json(AuthResponse {
        token,
        refresh_token: next_refresh_token,
        session: summary,
        user,
    }))
}

async fn list_sessions(
    State(state): State<AppState>,
    crate::auth::AuthUser(user_id): crate::auth::AuthUser,
    current_session: AuthSession,
) -> Result<Json<Vec<UserSessionSummary>>> {
    let sessions = sqlx::query_as::<_, UserSession>(
        r#"
        SELECT * FROM user_sessions
        WHERE user_id = $1
          AND revoked_at IS NULL
          AND expires_at > NOW()
        ORDER BY last_used_at DESC, created_at DESC
        "#,
    )
    .bind(user_id)
    .fetch_all(&state.db)
    .await?;

    Ok(Json(
        sessions
            .into_iter()
            .map(|session| session_summary(session, Some(current_session.0)))
            .collect(),
    ))
}

async fn revoke_session(
    State(state): State<AppState>,
    crate::auth::AuthUser(user_id): crate::auth::AuthUser,
    current_session: AuthSession,
    headers: HeaderMap,
    Json(req): Json<RevokeSessionRequest>,
) -> Result<Json<SessionMutationResponse>> {
    revoke_session_inner(&state, user_id, current_session.0, req.session_id, &headers).await
}

async fn revoke_session_by_path(
    State(state): State<AppState>,
    crate::auth::AuthUser(user_id): crate::auth::AuthUser,
    current_session: AuthSession,
    headers: HeaderMap,
    Path(session_id): Path<Uuid>,
) -> Result<Json<SessionMutationResponse>> {
    revoke_session_inner(&state, user_id, current_session.0, session_id, &headers).await
}

async fn revoke_session_inner(
    state: &AppState,
    user_id: Uuid,
    current_session_id: Uuid,
    session_id: Uuid,
    headers: &HeaderMap,
) -> Result<Json<SessionMutationResponse>> {
    let affected = sqlx::query(
        r#"
        UPDATE user_sessions
        SET revoked_at = NOW(), updated_at = NOW()
        WHERE id = $1
          AND user_id = $2
          AND revoked_at IS NULL
        "#,
    )
    .bind(session_id)
    .bind(user_id)
    .execute(&state.db)
    .await?
    .rows_affected();

    if affected == 0 {
        return Err(AppError::NotFound("Session not found".to_string()));
    }

    let _ = crate::db::insert_audit_log(
        &state.db,
        Some(user_id),
        Some(current_session_id),
        "auth.session_revoke",
        resolve_ip(headers).as_deref(),
        resolve_user_agent(headers).as_deref(),
        serde_json::json!({ "revoked_session_id": session_id }),
    )
    .await;

    Ok(Json(SessionMutationResponse {
        ok: true,
        session_id: Some(session_id),
        revoked_count: None,
    }))
}

async fn revoke_other_sessions(
    State(state): State<AppState>,
    crate::auth::AuthUser(user_id): crate::auth::AuthUser,
    current_session: AuthSession,
    headers: HeaderMap,
) -> Result<Json<SessionMutationResponse>> {
    let result = sqlx::query(
        r#"
        UPDATE user_sessions
        SET revoked_at = NOW(), updated_at = NOW()
        WHERE user_id = $1
          AND id <> $2
          AND revoked_at IS NULL
        "#,
    )
    .bind(user_id)
    .bind(current_session.0)
    .execute(&state.db)
    .await?;

    let _ = crate::db::insert_audit_log(
        &state.db,
        Some(user_id),
        Some(current_session.0),
        "auth.session_revoke_others",
        resolve_ip(&headers).as_deref(),
        resolve_user_agent(&headers).as_deref(),
        serde_json::json!({ "revoked_count": result.rows_affected() }),
    )
    .await;

    Ok(Json(SessionMutationResponse {
        ok: true,
        session_id: None,
        revoked_count: Some(result.rows_affected()),
    }))
}

async fn logout(
    State(state): State<AppState>,
    crate::auth::AuthUser(user_id): crate::auth::AuthUser,
    current_session: AuthSession,
    headers: HeaderMap,
) -> Result<Json<SessionMutationResponse>> {
    sqlx::query(
        r#"
        UPDATE user_sessions
        SET revoked_at = NOW(), updated_at = NOW()
        WHERE id = $1
          AND user_id = $2
          AND revoked_at IS NULL
        "#,
    )
    .bind(current_session.0)
    .bind(user_id)
    .execute(&state.db)
    .await?;

    let _ = crate::db::insert_audit_log(
        &state.db,
        Some(user_id),
        Some(current_session.0),
        "auth.logout",
        resolve_ip(&headers).as_deref(),
        resolve_user_agent(&headers).as_deref(),
        serde_json::json!({}),
    )
    .await;

    Ok(Json(SessionMutationResponse {
        ok: true,
        session_id: Some(current_session.0),
        revoked_count: None,
    }))
}
