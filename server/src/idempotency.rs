use axum::http::HeaderMap;
use serde::{de::DeserializeOwned, Serialize};
use uuid::Uuid;

use crate::{
    error::{AppError, Result},
    AppState,
};

const HEADER_NAME: &str = "x-idempotency-key";

pub fn extract_idempotency_key(headers: &HeaderMap) -> Result<Option<String>> {
    let Some(value) = headers.get(HEADER_NAME) else {
        return Ok(None);
    };

    let key = value
        .to_str()
        .map_err(|_| AppError::BadRequest("Invalid idempotency key header".to_string()))?
        .trim()
        .to_string();

    if key.is_empty() {
        return Err(AppError::BadRequest(
            "Idempotency key cannot be empty".to_string(),
        ));
    }
    if key.len() > 128 {
        return Err(AppError::BadRequest(
            "Idempotency key is too long".to_string(),
        ));
    }
    if !key
        .chars()
        .all(|ch| ch.is_ascii_alphanumeric() || matches!(ch, '-' | '_' | ':' | '.'))
    {
        return Err(AppError::BadRequest(
            "Idempotency key contains unsupported characters".to_string(),
        ));
    }

    Ok(Some(key))
}

pub async fn load_idempotent_response<T: DeserializeOwned>(
    state: &AppState,
    user_id: Uuid,
    operation: &str,
    key: Option<&str>,
) -> Result<Option<T>> {
    let Some(key) = key else {
        return Ok(None);
    };

    let response = sqlx::query_scalar::<_, serde_json::Value>(
        r#"
        SELECT response_body
        FROM idempotency_keys
        WHERE user_id = $1 AND operation = $2 AND idempotency_key = $3
        "#,
    )
    .bind(user_id)
    .bind(operation)
    .bind(key)
    .fetch_optional(&state.db)
    .await?;

    response
        .map(serde_json::from_value::<T>)
        .transpose()
        .map_err(|_| AppError::Internal)
}

pub async fn store_idempotent_response<T: Serialize>(
    state: &AppState,
    user_id: Uuid,
    operation: &str,
    key: Option<&str>,
    response: &T,
) -> Result<()> {
    let Some(key) = key else {
        return Ok(());
    };

    let response_body = serde_json::to_value(response).map_err(|_| AppError::Internal)?;
    sqlx::query(
        r#"
        INSERT INTO idempotency_keys (user_id, operation, idempotency_key, response_body)
        VALUES ($1, $2, $3, $4)
        ON CONFLICT (user_id, operation, idempotency_key)
        DO UPDATE SET response_body = EXCLUDED.response_body
        "#,
    )
    .bind(user_id)
    .bind(operation)
    .bind(key)
    .bind(response_body)
    .execute(&state.db)
    .await?;

    Ok(())
}

#[cfg(test)]
mod tests {
    use axum::http::{HeaderMap, HeaderValue};

    use super::*;

    #[test]
    fn accepts_safe_idempotency_key() {
        let mut headers = HeaderMap::new();
        headers.insert(
            "x-idempotency-key",
            HeaderValue::from_static("msg_123:abc-def"),
        );

        let key = extract_idempotency_key(&headers).expect("valid key");
        assert_eq!(key.as_deref(), Some("msg_123:abc-def"));
    }

    #[test]
    fn rejects_invalid_idempotency_key() {
        let mut headers = HeaderMap::new();
        headers.insert("x-idempotency-key", HeaderValue::from_static("bad key"));

        let error = extract_idempotency_key(&headers).expect_err("invalid key should fail");
        assert!(matches!(error, AppError::BadRequest(_)));
    }
}
