import { translate } from "./translate";
import { useChatStore } from "../store/useChatStore";

export function useI18n() {
  const language = useChatStore((state) => state.language);
  return {
    language,
    t: (key: string) => translate(language, key),
  };
}
