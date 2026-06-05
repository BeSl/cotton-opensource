export type RuntimeProfile = "development" | "staging" | "production";

type RuntimeEnv = Record<string, string | boolean | undefined> & {
  DEV?: boolean;
  MODE?: string;
};

export interface RuntimeEndpoints {
  profile: RuntimeProfile;
  apiBaseUrl: string;
  wsBaseUrl: string;
  liveKitUrl: string | null;
}

const PROFILE_DEFAULTS: Record<RuntimeProfile, { apiBaseUrl: string; liveKitUrl: string | null }> = {
  development: {
    apiBaseUrl: "http://127.0.0.1:8008/api/v1",
    liveKitUrl: null,
  },
  // Real staging/production endpoints are supplied via VITE_*/COTTON_* env vars
  // (see desktop-app/.env.example); defaults stay on localhost so no
  // deployment-specific host is baked into the open-source build.
  staging: {
    apiBaseUrl: "http://127.0.0.1:8008/api/v1",
    liveKitUrl: null,
  },
  production: {
    apiBaseUrl: "http://127.0.0.1:8008/api/v1",
    liveKitUrl: null,
  },
};

function normalizeProfile(rawProfile: string | undefined, isDev: boolean): RuntimeProfile {
  const normalized = rawProfile?.trim().toLowerCase();
  if (normalized === "development" || normalized === "dev" || normalized === "local") {
    return "development";
  }
  if (normalized === "staging" || normalized === "stage") {
    return "staging";
  }
  if (normalized === "production" || normalized === "prod") {
    return "production";
  }
  return isDev ? "development" : "production";
}

function normalizeApiBaseUrl(rawUrl: string) {
  const trimmed = rawUrl.trim().replace(/\/+$/, "");
  if (!trimmed) return PROFILE_DEFAULTS.production.apiBaseUrl;
  return trimmed.endsWith("/api/v1") ? trimmed : `${trimmed}/api/v1`;
}

function normalizeOptionalUrl(rawUrl: string | undefined) {
  const trimmed = rawUrl?.trim();
  return trimmed ? trimmed.replace(/\/+$/, "") : null;
}

function toWsBaseUrl(apiBaseUrl: string) {
  return apiBaseUrl
    .replace(/^https:/, "wss:")
    .replace(/^http:/, "ws:")
    .replace(/\/api\/v1$/, "/ws");
}

function profileEnvKey(profile: RuntimeProfile, suffix: string) {
  const prefix = profile === "development" ? "DEV" : profile === "staging" ? "STAGE" : "PROD";
  return `VITE_${prefix}_${suffix}`;
}

export function resolveRuntimeEndpoints(
  env: RuntimeEnv,
  options?: { location?: Location },
): RuntimeEndpoints {
  const isDev = Boolean(env.DEV);
  const profile = normalizeProfile(
    String(env.VITE_COTTON_ENV_PROFILE ?? env.COTTON_ENV_PROFILE ?? env.APP_ENV ?? env.MODE ?? ""),
    isDev,
  );

  const apiOverride = normalizeOptionalUrl(
    String(
      env.VITE_API_BASE_URL ??
        env[profileEnvKey(profile, "API_BASE_URL")] ??
        "",
    ),
  );
  const wsOverride = normalizeOptionalUrl(
    String(
      env.VITE_WS_BASE_URL ??
        env[profileEnvKey(profile, "WS_BASE_URL")] ??
        "",
    ),
  );

  if (isDev && options?.location) {
    const protocol = options.location.protocol === "https:" ? "wss:" : "ws:";
    return {
      profile,
      apiBaseUrl: apiOverride ?? "/api/v1",
      wsBaseUrl: wsOverride ?? `${protocol}//${options.location.host}/ws`,
      liveKitUrl: normalizeOptionalUrl(
        String(env.VITE_LIVEKIT_URL ?? env[profileEnvKey(profile, "LIVEKIT_URL")] ?? ""),
      ),
    };
  }

  const defaults = PROFILE_DEFAULTS[profile];
  const apiBaseUrl = normalizeApiBaseUrl(
    String(
      apiOverride ?? defaults.apiBaseUrl,
    ),
  );
  const liveKitUrl = normalizeOptionalUrl(
    String(
      env.VITE_LIVEKIT_URL ??
        env[profileEnvKey(profile, "LIVEKIT_URL")] ??
        defaults.liveKitUrl ??
        "",
    ),
  );

  return {
    profile,
    apiBaseUrl,
    wsBaseUrl: wsOverride ?? toWsBaseUrl(apiBaseUrl),
    liveKitUrl,
  };
}
