import { messages } from "./messages";
import type { Language } from "../types/chat";

function getPathValue(source: unknown, path: string): string {
  const value = path.split(".").reduce<unknown>((accumulator, key) => {
    if (accumulator && typeof accumulator === "object" && key in accumulator) {
      return (accumulator as Record<string, unknown>)[key];
    }
    return undefined;
  }, source);

  return typeof value === "string" ? value : path;
}

export function translate(language: Language, key: string): string {
  return getPathValue(messages[language], key);
}

export function translateError(language: Language, message: string): string {
  const normalized = message.trim().toLowerCase();

  if (normalized.startsWith("failed to fetch")) {
    return translate(language, "errors.failedToFetch");
  }

  if (normalized === "network request failed") {
    return translate(language, "errors.networkRequestFailed");
  }

  if (normalized === "request failed") {
    return translate(language, "errors.requestFailed");
  }

  if (normalized.includes("too many requests")) {
    return translate(language, "errors.rateLimited");
  }

  if (normalized === "login failed") {
    return translate(language, "errors.loginFailed");
  }

  if (normalized === "registration failed") {
    return translate(language, "errors.registrationFailed");
  }

  if (normalized === "profile update failed") {
    return translate(language, "errors.profileUpdateFailed");
  }

  if (normalized === "avatar upload failed") {
    return translate(language, "errors.avatarUploadFailed");
  }

  return message;
}
