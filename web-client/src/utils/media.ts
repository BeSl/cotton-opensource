import { API_BASE_URL, resolveBackendMediaUrl } from "../services/backend";

export function resolveMediaUrl(value?: string | null) {
  if (!value) return null;
  if (/^(https?:|blob:|data:)/i.test(value)) return value;
  return API_BASE_URL ? new URL(value.startsWith("/") ? value : `/${value}`, API_BASE_URL).toString() : resolveBackendMediaUrl(value);
}

export function initials(label: string) {
  return label
    .split(/\s+/)
    .map((part) => part[0]?.toUpperCase())
    .filter(Boolean)
    .slice(0, 2)
    .join("");
}
