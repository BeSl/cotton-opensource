use crate::error::AppError;
use argon2::{
    password_hash::{rand_core::OsRng, PasswordHash, PasswordHasher, PasswordVerifier, SaltString},
    Argon2,
};
use axum::{
    extract::FromRequestParts,
    http::{header, request::Parts},
};
use jsonwebtoken::{decode, encode, DecodingKey, EncodingKey, Header, Validation};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Debug, Serialize, Deserialize)]
pub struct Claims {
    pub sub: String, // user_id
    pub sid: String, // session_id
    pub iss: String,
    pub aud: String,
    pub iat: usize,
    pub nbf: usize,
    pub exp: usize,
}

pub fn hash_password(password: &str) -> Result<String, AppError> {
    let salt = SaltString::generate(&mut OsRng);
    let argon2 = Argon2::default();

    argon2
        .hash_password(password.as_bytes(), &salt)
        .map(|hash| hash.to_string())
        .map_err(|_| AppError::Internal)
}

pub fn verify_password(password: &str, hash: &str) -> Result<bool, AppError> {
    let parsed_hash = PasswordHash::new(hash).map_err(|_| AppError::Internal)?;
    Ok(Argon2::default()
        .verify_password(password.as_bytes(), &parsed_hash)
        .is_ok())
}

pub fn create_token(user_id: Uuid, session_id: Uuid, config: &crate::config::Config) -> Result<String, AppError> {
    let now = chrono::Utc::now();
    let issued_at = now.timestamp() as usize;
    let expiration = now
        .checked_add_signed(chrono::Duration::hours(config.jwt_ttl_hours))
        .ok_or(AppError::Internal)?
        .timestamp() as usize;

    let claims = Claims {
        sub: user_id.to_string(),
        sid: session_id.to_string(),
        iss: config.jwt_issuer.clone(),
        aud: config.jwt_audience.clone(),
        iat: issued_at,
        nbf: issued_at.saturating_sub(5),
        exp: expiration,
    };

    encode(
        &Header::default(),
        &claims,
        &EncodingKey::from_secret(config.jwt_secret.as_bytes()),
    )
    .map_err(|_| AppError::Internal)
}

pub fn verify_token(token: &str, config: &crate::config::Config) -> Result<Claims, AppError> {
    let mut validation = Validation::default();
    validation.set_issuer(&[config.jwt_issuer.as_str()]);
    validation.set_audience(&[config.jwt_audience.as_str()]);
    validation.validate_nbf = true;
    validation.required_spec_claims.extend(["exp".into(), "iat".into(), "nbf".into(), "iss".into(), "aud".into(), "sub".into()]);

    decode::<Claims>(
        token,
        &DecodingKey::from_secret(config.jwt_secret.as_bytes()),
        &validation,
    )
    .map(|data| data.claims)
    .map_err(|_| AppError::Auth("Invalid token".to_string()))
}

pub struct AuthUser(pub Uuid);
#[derive(Clone)]
pub struct AuthSession(pub Uuid);

impl FromRequestParts<crate::AppState> for AuthUser {
    type Rejection = AppError;

    async fn from_request_parts(
        parts: &mut Parts,
        state: &crate::AppState,
    ) -> Result<Self, Self::Rejection> {
        let auth_header = parts
            .headers
            .get(header::AUTHORIZATION)
            .and_then(|value| value.to_str().ok())
            .ok_or_else(|| AppError::Auth("Missing authorization header".to_string()))?;

        let bearer = auth_header
            .strip_prefix("Bearer ")
            .ok_or_else(|| AppError::Auth("Invalid authorization header".to_string()))?;

        let claims = verify_token(bearer, &state.config)?;

        let user_id = Uuid::parse_str(&claims.sub)
            .map_err(|_| AppError::Auth("Invalid user ID".to_string()))?;

        let session_id = Uuid::parse_str(&claims.sid)
            .map_err(|_| AppError::Auth("Invalid session ID".to_string()))?;

        let session_is_active = sqlx::query_scalar::<_, bool>(
            r#"
            SELECT EXISTS(
                SELECT 1
                FROM user_sessions
                WHERE id = $1
                  AND user_id = $2
                  AND revoked_at IS NULL
                  AND expires_at > NOW()
            )
            "#,
        )
        .bind(session_id)
        .bind(user_id)
        .fetch_one(&state.db)
        .await
        .map_err(|_| AppError::Internal)?;

        if !session_is_active {
            return Err(AppError::Auth("Session is no longer active".to_string()));
        }

        parts.extensions.insert(AuthSession(session_id));
        Ok(AuthUser(user_id))
    }
}

impl FromRequestParts<crate::AppState> for AuthSession {
    type Rejection = AppError;

    async fn from_request_parts(
        parts: &mut Parts,
        _state: &crate::AppState,
    ) -> Result<Self, Self::Rejection> {
        parts
            .extensions
            .get::<AuthSession>()
            .cloned()
            .ok_or_else(|| AppError::Auth("Missing session context".to_string()))
    }
}
