import { useEffect, useState } from "react";
import { checkBackendReady } from "../services/backend";

export function useBackendStatus() {
  const [backendStatus, setBackendStatus] = useState<"checking" | "ready" | "offline">("checking");

  useEffect(() => {
    let active = true;

    const check = async () => {
      try {
        const ready = await checkBackendReady();
        if (active) setBackendStatus(ready ? "ready" : "offline");
      } catch {
        if (active) setBackendStatus("offline");
      }
    };

    void check();
    const interval = window.setInterval(() => void check(), 15000);

    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, []);

  return backendStatus;
}
