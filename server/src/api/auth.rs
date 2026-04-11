use axum::{extract::State, routing::post, Json, Router};
use uuid::Uuid;

use crate::{
    auth::{create_token, hash_password, verify_password},
    error::{AppError, Result},
    models::{AuthResponse, LoginRequest, RegisterRequest, User},
    AppState,
};

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/register", post(register))
        .route("/login", post(login))
}

async fn register(
    State(state): State<AppState>,
    Json(req): Json<RegisterRequest>,
) -> Result<Json<AuthResponse>> {
    // Check if user exists
    let existing =
        sqlx::query_as::<_, User>("SELECT * FROM users WHERE username = $1 OR email = $2")
            .bind(&req.username)
            .bind(&req.email)
            .fetch_optional(&state.db)
            .await?;

    if existing.is_some() {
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
    .bind(&req.username)
    .bind(&req.email)
    .bind(&password_hash)
    .bind(&req.display_name)
    .fetch_one(&state.db)
    .await?;

    // Generate token
    let token = create_token(user.id, &state.config.jwt_secret)?;
    tracing::info!(
        audit_event = "register",
        user_id = %user.id,
        username = %user.username,
        email = %user.email,
        "audit"
    );

    Ok(Json(AuthResponse { token, user }))
}

async fn login(
    State(state): State<AppState>,
    Json(req): Json<LoginRequest>,
) -> Result<Json<AuthResponse>> {
    // Find user
    let user = sqlx::query_as::<_, User>("SELECT * FROM users WHERE username = $1")
        .bind(&req.username)
        .fetch_optional(&state.db)
        .await?
        .ok_or_else(|| AppError::Auth("Invalid credentials".to_string()))?;

    // Verify password
    if !verify_password(&req.password, &user.password_hash)? {
        return Err(AppError::Auth("Invalid credentials".to_string()));
    }

    // Generate token
    let token = create_token(user.id, &state.config.jwt_secret)?;
    tracing::info!(
        audit_event = "login",
        user_id = %user.id,
        username = %user.username,
        "audit"
    );

    Ok(Json(AuthResponse { token, user }))
}
