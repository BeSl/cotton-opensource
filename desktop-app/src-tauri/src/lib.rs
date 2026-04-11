#[cfg(target_os = "windows")]
use window_vibrancy::{apply_acrylic, apply_blur, clear_acrylic, clear_blur};

#[tauri::command]
fn set_acrylic_enabled(window: tauri::Window, enabled: bool) -> Result<(), String> {
  #[cfg(target_os = "windows")]
  {
    let result = if enabled {
      apply_acrylic(&window, Some((18, 22, 30, 214))).or_else(|_| apply_blur(&window, Some((18, 22, 30, 180))))
    } else {
      clear_acrylic(&window).or_else(|_| clear_blur(&window))
    };

    return result.map_err(|error| error.to_string());
  }

  #[allow(unreachable_code)]
  Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .plugin(tauri_plugin_http::init())
    .invoke_handler(tauri::generate_handler![set_acrylic_enabled])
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
    .run(tauri::generate_context!())
    .expect("error while running tauri application");
}
