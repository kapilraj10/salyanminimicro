"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { translations, type Language } from "@/lib/i18n/translations";

type LanguageState = {
  language: Language;
  setLanguage: (language: Language) => void;
  toggleLanguage: () => void;
};

export const useLanguageStore = create<LanguageState>()(
  persist(
    (set, get) => ({
      language: "en",
      setLanguage: (language) => set({ language }),
      toggleLanguage: () => set({ language: get().language === "en" ? "ne" : "en" }),
    }),
    {
      name: "smm-language",
      storage: createJSONStorage(() => localStorage),
      // Rehydrated in LanguageProvider after mount to avoid hydration mismatches.
      skipHydration: true,
    },
  ),
);

/** Current language + its dictionary. */
export function useTranslation() {
  const language = useLanguageStore((s) => s.language);
  return { language, t: translations[language] };
}
