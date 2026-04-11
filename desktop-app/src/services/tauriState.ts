import { invoke } from "@tauri-apps/api/core";

export const tauriState = {
  getSnapshot: () => invoke<Record<string, unknown>>("state_get_snapshot"),
  setSnapshot: (snapshot: Record<string, unknown>) => invoke("state_set_snapshot", { snapshot }),
};
