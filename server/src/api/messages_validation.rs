use std::path::Path as FsPath;

use crate::{
    error::{AppError, Result},
    models::MessageAttachment,
};

pub(crate) fn normalize_reaction_emoji(value: &str) -> Result<String> {
    let emoji = value.trim();
    if emoji.is_empty() || emoji.chars().count() > 16 {
        return Err(AppError::BadRequest("Invalid reaction emoji".to_string()));
    }
    Ok(emoji.to_string())
}

pub(crate) fn normalize_message_type(value: Option<&str>) -> Result<String> {
    let normalized = value.unwrap_or("text").trim().to_lowercase();
    match normalized.as_str() {
        "text" | "image" | "video" | "audio" | "voice_note" | "file" => Ok(normalized),
        _ => Err(AppError::BadRequest("Unsupported message type".to_string())),
    }
}

fn infer_kind_from_mime(mime: &str) -> &'static str {
    if mime.starts_with("image/") {
        "image"
    } else if mime.starts_with("video/") {
        "video"
    } else if mime.starts_with("audio/") {
        "audio"
    } else {
        "file"
    }
}

fn is_supported_media_kind(kind: &str) -> bool {
    matches!(kind, "image" | "video" | "audio" | "voice_note" | "file")
}

pub(crate) fn normalize_upload_kind(
    kind: Option<&str>,
    file_name: &str,
    mime_type: &str,
) -> Result<String> {
    let normalized = kind
        .map(|value| value.trim().to_lowercase())
        .filter(|value| !value.is_empty())
        .unwrap_or_else(|| {
            if file_name.to_lowercase().starts_with("voice-note-") {
                "voice_note".to_string()
            } else {
                infer_kind_from_mime(mime_type).to_string()
            }
        });

    if !is_supported_media_kind(&normalized) {
        return Err(AppError::BadRequest("Unsupported upload type".to_string()));
    }

    if normalized == "voice_note" && !mime_type.starts_with("audio/") {
        return Err(AppError::BadRequest(
            "Voice notes must be uploaded with an audio mime type".to_string(),
        ));
    }

    Ok(normalized)
}

pub(crate) fn attachment_bucket(kind: &str) -> &'static str {
    match kind {
        "image" => "images",
        "video" => "videos",
        "audio" | "voice_note" => "audio",
        _ => "files",
    }
}

pub(crate) fn is_allowed_upload(kind: &str, mime_type: &str, extension: &str) -> bool {
    let extension = extension.trim().to_lowercase();
    match kind {
        "image" => matches!(
            (mime_type, extension.as_str()),
            ("image/jpeg", "jpg" | "jpeg")
                | ("image/png", "png")
                | ("image/webp", "webp")
                | ("image/gif", "gif")
                | ("image/avif", "avif")
        ),
        "video" => matches!(
            (mime_type, extension.as_str()),
            ("video/mp4", "mp4")
                | ("video/webm", "webm")
                | ("video/quicktime", "mov")
                | ("video/ogg", "ogv")
        ),
        "audio" | "voice_note" => matches!(
            (mime_type, extension.as_str()),
            ("audio/mpeg", "mp3")
                | ("audio/mp4", "m4a")
                | ("audio/aac", "aac")
                | ("audio/wav", "wav")
                | ("audio/x-wav", "wav")
                | ("audio/webm", "webm")
                | ("audio/ogg", "ogg" | "opus")
                | ("audio/opus", "opus")
                | ("audio/flac", "flac")
        ),
        "file" => matches!(
            extension.as_str(),
            "pdf"
                | "txt"
                | "md"
                | "csv"
                | "json"
                | "zip"
                | "rar"
                | "7z"
                | "doc"
                | "docx"
                | "xls"
                | "xlsx"
                | "ppt"
                | "pptx"
        ),
        _ => false,
    }
}

pub(crate) fn matches_file_signature(kind: &str, mime_type: &str, data: &[u8]) -> bool {
    match kind {
        "image" => match mime_type {
            "image/jpeg" => data.starts_with(&[0xFF, 0xD8, 0xFF]),
            "image/png" => data.starts_with(&[0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A]),
            "image/webp" => data.len() >= 12 && &data[0..4] == b"RIFF" && &data[8..12] == b"WEBP",
            "image/gif" => data.starts_with(b"GIF87a") || data.starts_with(b"GIF89a"),
            "image/avif" => data.len() >= 12 && &data[4..8] == b"ftyp",
            _ => false,
        },
        "video" => match mime_type {
            "video/mp4" | "video/quicktime" => data.len() >= 12 && &data[4..8] == b"ftyp",
            "video/webm" => data.starts_with(&[0x1A, 0x45, 0xDF, 0xA3]),
            "video/ogg" => data.starts_with(b"OggS"),
            _ => false,
        },
        "audio" | "voice_note" => match mime_type {
            "audio/mpeg" => (data.len() >= 3 && &data[0..3] == b"ID3") || data.first() == Some(&0xFF),
            "audio/mp4" | "audio/aac" => data.len() >= 8 && &data[4..8] == b"ftyp",
            "audio/wav" | "audio/x-wav" => data.len() >= 12 && &data[0..4] == b"RIFF" && &data[8..12] == b"WAVE",
            "audio/webm" => data.starts_with(&[0x1A, 0x45, 0xDF, 0xA3]),
            "audio/ogg" | "audio/opus" => data.starts_with(b"OggS"),
            "audio/flac" => data.starts_with(b"fLaC"),
            _ => false,
        },
        "file" => match mime_type {
            "application/pdf" => data.starts_with(b"%PDF-"),
            "application/zip" => data.starts_with(&[0x50, 0x4B, 0x03, 0x04]),
            "application/x-7z-compressed" => data.starts_with(&[0x37, 0x7A, 0xBC, 0xAF, 0x27, 0x1C]),
            "application/vnd.rar" => data.starts_with(b"Rar!"),
            "text/plain" | "text/markdown" | "text/csv" | "application/json" => true,
            "application/msword"
            | "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            | "application/vnd.ms-excel"
            | "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            | "application/vnd.ms-powerpoint"
            | "application/vnd.openxmlformats-officedocument.presentationml.presentation" => true,
            _ => false,
        },
        _ => false,
    }
}

pub(crate) fn validate_attachment(attachment: &MessageAttachment) -> Result<()> {
    let kind = attachment.kind.as_str();
    let mime = attachment.mime_type.trim().to_lowercase();
    let file_name = attachment.file_name.trim();

    if attachment.url.trim().is_empty() || file_name.is_empty() {
        return Err(AppError::BadRequest(
            "Attachment metadata is incomplete".to_string(),
        ));
    }
    if file_name.len() > 180 || file_name.contains('/') || file_name.contains('\\') || file_name.contains('\0') {
        return Err(AppError::BadRequest(
            "Attachment file name is invalid".to_string(),
        ));
    }
    if attachment.size_bytes <= 0 {
        return Err(AppError::BadRequest(
            "Attachment size must be positive".to_string(),
        ));
    }
    if !is_supported_media_kind(kind) {
        return Err(AppError::BadRequest(
            "Unsupported attachment type".to_string(),
        ));
    }
    if kind == "voice_note" && !mime.starts_with("audio/") {
        return Err(AppError::BadRequest(
            "Voice notes must use an audio mime type".to_string(),
        ));
    }
    Ok(())
}

pub(crate) fn normalize_message_content(content: &str) -> String {
    content.replace("\r\n", "\n").replace('\r', "\n").trim().to_string()
}

pub(crate) fn validate_message_content(content: &str, max_len: usize) -> Result<()> {
    if content.is_empty() {
        return Err(AppError::BadRequest("Message cannot be empty".to_string()));
    }
    if content.chars().count() > max_len {
        return Err(AppError::BadRequest("Message is too large".to_string()));
    }
    Ok(())
}

pub(crate) fn normalize_search_query(query: &str, max_len: usize) -> Result<String> {
    let normalized = query.trim();
    if normalized.is_empty() {
        return Ok(String::new());
    }
    if normalized.chars().count() > max_len {
        return Err(AppError::BadRequest("Search query is too large".to_string()));
    }
    Ok(normalized.to_lowercase())
}

pub(crate) fn extension_from_filename(filename: &str) -> Option<String> {
    FsPath::new(filename)
        .extension()
        .and_then(|value| value.to_str())
        .map(|value| value.trim().to_lowercase())
        .filter(|value| !value.is_empty() && value.len() <= 10)
}
