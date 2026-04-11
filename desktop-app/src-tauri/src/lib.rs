use tauri::Manager;

#[cfg(target_os = "windows")]
use window_vibrancy::{apply_acrylic, clear_acrylic};

#[tauri::command]
fn set_acrylic_enabled(window: tauri::Window, enabled: bool) -> Result<(), String> {
  #[cfg(target_os = "windows")]
  {
    let result = if enabled {
      apply_acrylic(&window, Some((18, 22, 30, 196)))
    } else {
      clear_acrylic(&window)
    };

    return result.map_err(|error| error.to_string());
  }

  #[allow(unreachable_code)]
  Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .invoke_handler(tauri::generate_handler![set_acrylic_enabled])
    .setup(|app| {
      if cfg!(debug_assertions) {
        app.handle().plugin(
          tauri_plugin_log::Builder::default()
            .level(log::LevelFilter::Info)
            .build(),
        )?;
      }

      #[cfg(target_os = "windows")]
      if let Some(window) = app.get_webview_window("main") {
        let _ = apply_acrylic(&window, Some((18, 22, 30, 196)));
      }

      Ok(())
    })
    .run(tauri::generate_context!())
    .expect("error while running tauri application");
}
