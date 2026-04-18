use std::env;
use std::path::PathBuf;

/// Keys from `desktop-app/.env.production` that must match the Vite bundle for release builds.
const EMBED_KEYS: &[&str] = &[
  "VITE_API_BASE_URL",
  "VITE_WS_BASE_URL",
  "VITE_COTTON_ENV_PROFILE",
  "COTTON_API_BASE_URL",
  "COTTON_WS_BASE_URL",
];

fn strip_env_quotes(raw: &str) -> &str {
  let trimmed = raw.trim();
  if trimmed.len() >= 2 {
    let bytes = trimmed.as_bytes();
    let is_double = bytes[0] == b'"' && bytes[bytes.len() - 1] == b'"';
    let is_single = bytes[0] == b'\'' && bytes[bytes.len() - 1] == b'\'';
    if is_double || is_single {
      return &trimmed[1..trimmed.len() - 1];
    }
  }
  trimmed
}

fn main() {
  let manifest_dir = PathBuf::from(env!("CARGO_MANIFEST_DIR"));
  let desktop_app_dir = manifest_dir
    .parent()
    .expect("Cargo.toml should live in desktop-app/src-tauri");

  // Only bake URLs into the native binary for release builds so `cargo tauri dev` keeps
  // matching `debug_assertions` defaults and Vite dev proxy behavior.
  if env::var("PROFILE").unwrap_or_default() == "release" {
    let prod_env = desktop_app_dir.join(".env.production");
    if prod_env.exists() {
      if let Ok(content) = std::fs::read_to_string(&prod_env) {
        for line in content.lines() {
          let line = line.trim();
          if line.is_empty() || line.starts_with('#') {
            continue;
          }
          let Some((key, value)) = line.split_once('=') else {
            continue;
          };
          let key = key.trim();
          if !EMBED_KEYS.iter().any(|candidate| *candidate == key) {
            continue;
          }
          let value = strip_env_quotes(value);
          if value.is_empty() {
            continue;
          }
          println!("cargo:rustc-env={key}={value}");
        }
      }
    }
  }

  println!("cargo:rerun-if-changed={}", desktop_app_dir.join(".env.production").display());

  tauri_build::build()
}
