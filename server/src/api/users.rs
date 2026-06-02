use std::path::Path;

use axum::{
    extract::{Multipart, Path as AxumPath, Query, State},
    routing::{get, post},
    Json, Router,
};
use chrono::{DateTime, Utc};
use serde::Deserialize;
use serde_json::Value;
use tokio::io::AsyncWriteExt;
use uuid::Uuid;

use crate::{
    auth::AuthUser,
    error::{AppError, Result},
    models::{MessageAttachment, UpdateProfileRequest, User, UserProfileAttachmentItem, UserProfileMediaResponse},
    AppState,
};

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/", get(list_users))
        .route("/me", get(get_current_user).patch(update_current_user))
        .route("/me/avatar", post(upload_avatar))
        .route("/{user_id}/media", get(get_user_media))
        .route("/{user_id}", get(get_user))
}

#[derive(Deserialize)]
struct UsersQuery {
    #[serde(default)]
    q: Option<String>,
}

#[derive(sqlx::FromRow)]
struct UserMediaRow {
    id: Uuid,
    room_id: Uuid,
    attachments: Value,
    created_at: DateTime<Utc>,
}

fn parse_attachments(value: Value) -> Vec<MessageAttachment> {
    serde_json::from_value(value).unwrap_or_default()
}

async fn list_users(
    State(state): State<AppState>,
    AuthUser(user_id): AuthUser,
    Query(query): Query<UsersQuery>,
) -> Result<Json<Vec<User>>> {
    let search = query.q.unwrap_or_default().trim().to_lowercase();

    let users = if search.is_empty() {
        Vec::new()
    } else {
        let pattern = format!("%{search}%");
        sqlx::query_as::<_, User>(
            r#"
            SELECT * FROM users
            WHERE id <> $1
              AND (
                LOWER(username) LIKE $2
                OR LOWER(email) LIKE $2
                OR LOWER(COALESCE(display_name, '')) LIKE $2
              )
            ORDER BY COALESCE(display_name, username), username
            LIMIT 20
            "#,
        )
        .bind(user_id)
        .bind(pattern)
        .fetch_all(&state.db)
        .await?
    };

    Ok(Json(users))
}

async fn get_current_user(
    State(state): State<AppState>,
    AuthUser(user_id): AuthUser,
) -> Result<Json<User>> {
    let user = sqlx::query_as::<_, User>("SELECT * FROM users WHERE id = $1")
        .bind(user_id)
        .fetch_optional(&state.db)
        .await?
        .ok_or_else(|| AppError::NotFound("User not found".to_string()))?;

    Ok(Json(user))
}

async fn update_current_user(
    State(state): State<AppState>,
    AuthUser(user_id): AuthUser,
    Json(req): Json<UpdateProfileRequest>,
) -> Result<Json<User>> {
    let display_name = req
        .display_name
        .as_ref()
        .map(|value| value.trim())
        .filter(|value| !value.is_empty())
        .map(ToOwned::to_owned);
    let avatar_url = req
        .avatar_url
        .as_ref()
        .map(|value| value.trim())
        .filter(|value| !value.is_empty())
        .map(ToOwned::to_owned);
    let bio = req
        .bio
        .as_ref()
        .map(|value| value.trim())
        .filter(|value| !value.is_empty())
        .map(ToOwned::to_owned);
    let accent_color = req
        .accent_color
        .as_ref()
        .map(|value| value.trim())
        .filter(|value| value.starts_with('#') && value.len() <= 9)
        .map(ToOwned::to_owned);

    if display_name.as_ref().is_some_and(|value| value.len() > 80) {
        return Err(AppError::BadRequest("Display name is too long".to_string()));
    }
    if bio.as_ref().is_some_and(|value| value.len() > 280) {
        return Err(AppError::BadRequest("Bio is too long".to_string()));
    }
    if req.accent_color.is_some() && accent_color.is_none() {
        return Err(AppError::BadRequest(
            "Accent color must be a hex value".to_string(),
        ));
    }

    let user = sqlx::query_as::<_, User>(
        r#"
        UPDATE users
        SET display_name = $2,
            avatar_url = COALESCE($3, avatar_url),
            bio = $4,
            accent_color = $5,
            updated_at = NOW()
        WHERE id = $1
        RETURNING *
        "#,
    )
    .bind(user_id)
    .bind(display_name)
    .bind(avatar_url)
    .bind(bio)
    .bind(accent_color)
    .fetch_optional(&state.db)
    .await?
    .ok_or_else(|| AppError::NotFound("User not found".to_string()))?;

    Ok(Json(user))
}

fn validate_extension(filename: &str) -> Option<&'static str> {
    let extension = Path::new(filename)
        .extension()?
        .to_string_lossy()
        .to_lowercase();

    match extension.as_str() {
        "png" => Some("png"),
        "jpg" | "jpeg" => Some("jpg"),
        "webp" => Some("webp"),
        _ => None,
    }
}

fn detect_image_extension(data: &[u8]) -> Option<&'static str> {
    if data.starts_with(&[0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A]) {
        return Some("png");
    }
    if data.starts_with(&[0xFF, 0xD8, 0xFF]) {
        return Some("jpg");
    }
    if data.len() >= 12 && &data[0..4] == b"RIFF" && &data[8..12] == b"WEBP" {
        return Some("webp");
    }
    None
}

async fn upload_avatar(
    State(state): State<AppState>,
    AuthUser(user_id): AuthUser,
    mut multipart: Multipart,
) -> Result<Json<User>> {
    let mut saved_avatar_url = None;

    while let Some(field) = multipart
        .next_field()
        .await
        .map_err(|_| AppError::BadRequest("Invalid multipart payload".to_string()))?
    {
        if field.name() != Some("avatar") {
            continue;
        }

        let filename = field
            .file_name()
            .ok_or_else(|| AppError::BadRequest("Avatar file name is required".to_string()))?;
        let declared_extension = validate_extension(filename).ok_or_else(|| {
            AppError::BadRequest("Only png, jpg and webp are allowed".to_string())
        })?;
        let data = field
            .bytes()
            .await
            .map_err(|_| AppError::BadRequest("Failed to read uploaded file".to_string()))?;

        if data.is_empty() {
            return Err(AppError::BadRequest("Avatar file is empty".to_string()));
        }

        if data.len() > state.config.max_upload_size {
            return Err(AppError::BadRequest("Avatar file is too large".to_string()));
        }
        let detected_extension = detect_image_extension(&data).ok_or_else(|| {
            AppError::BadRequest("Uploaded avatar is not a supported image".to_string())
        })?;
        if detected_extension != declared_extension {
            return Err(AppError::BadRequest(
                "Avatar content does not match file extension".to_string(),
            ));
        }

        let uploads_dir = Path::new(&state.config.upload_dir).join("avatars");
        tokio::fs::create_dir_all(&uploads_dir)
            .await
            .map_err(|_| AppError::Internal)?;

        let file_name = format!("{}-{}.{}", user_id, Uuid::new_v4(), detected_extension);
        let path = uploads_dir.join(&file_name);
        let mut file = tokio::fs::File::create(&path)
            .await
            .map_err(|_| AppError::Internal)?;
        file.write_all(&data)
            .await
            .map_err(|_| AppError::Internal)?;
        saved_avatar_url = Some(format!("/uploads/avatars/{file_name}"));
        break;
    }

    let avatar_url = saved_avatar_url
        .ok_or_else(|| AppError::BadRequest("Avatar file is required".to_string()))?;

    let user = sqlx::query_as::<_, User>(
        r#"
        UPDATE users
        SET avatar_url = $2,
            updated_at = NOW()
        WHERE id = $1
        RETURNING *
        "#,
    )
    .bind(user_id)
    .bind(avatar_url)
    .fetch_one(&state.db)
    .await?;

    tracing::info!(
        audit_event = "upload_avatar",
        user_id = %user_id,
        avatar_url = %user.avatar_url.clone().unwrap_or_default(),
        "audit"
    );

    Ok(Json(user))
}

async fn get_user(
    State(state): State<AppState>,
    AuthUser(_): AuthUser,
    AxumPath(user_id): AxumPath<Uuid>,
) -> Result<Json<User>> {
    let user = sqlx::query_as::<_, User>("SELECT * FROM users WHERE id = $1")
        .bind(user_id)
        .fetch_optional(&state.db)
        .await?
        .ok_or_else(|| AppError::NotFound("User not found".to_string()))?;

    Ok(Json(user))
}

async fn get_user_media(
    State(state): State<AppState>,
    AuthUser(requester_id): AuthUser,
    AxumPath(user_id): AxumPath<Uuid>,
) -> Result<Json<UserProfileMediaResponse>> {
    let user_exists = sqlx::query_scalar::<_, bool>("SELECT EXISTS(SELECT 1 FROM users WHERE id = $1)")
        .bind(user_id)
        .fetch_one(&state.db)
        .await?;

    if !user_exists {
        return Err(AppError::NotFound("User not found".to_string()));
    }

    let rows = sqlx::query_as::<_, UserMediaRow>(
        r#"
        SELECT
            m.id,
            m.room_id,
            m.attachments,
            m.created_at
        FROM messages m
        WHERE m.deleted_at IS NULL
          AND jsonb_array_length(m.attachments) > 0
          AND EXISTS(
            SELECT 1
            FROM room_members rm_me
            WHERE rm_me.room_id = m.room_id
              AND rm_me.user_id = $1
          )
          AND EXISTS(
            SELECT 1
            FROM room_members rm_target
            WHERE rm_target.room_id = m.room_id
              AND rm_target.user_id = $2
          )
        ORDER BY m.created_at DESC, m.id DESC
        LIMIT 200
        "#,
    )
    .bind(requester_id)
    .bind(user_id)
    .fetch_all(&state.db)
    .await?;

    let mut media = Vec::new();
    let mut audio = Vec::new();

    for row in rows {
        for attachment in parse_attachments(row.attachments) {
            let item = UserProfileAttachmentItem {
                id: attachment.id,
                message_id: row.id,
                room_id: row.room_id,
                kind: attachment.kind.clone(),
                url: attachment.url,
                mime_type: attachment.mime_type,
                file_name: attachment.file_name,
                size_bytes: attachment.size_bytes,
                created_at: row.created_at,
            };

            match attachment.kind.as_str() {
                "image" | "video" => {
                    if media.len() < 60 {
                        media.push(item);
                    }
                }
                "audio" | "voice_note" => {
                    if audio.len() < 60 {
                        audio.push(item);
                    }
                }
                _ => {}
            }

            if media.len() >= 60 && audio.len() >= 60 {
                break;
            }
        }

        if media.len() >= 60 && audio.len() >= 60 {
            break;
        }
    }

    Ok(Json(UserProfileMediaResponse { media, audio }))
}
