export const translationLanguages = {
  en: "English", es: "Español", fr: "Français", pt: "Português", id: "Bahasa Indonesia",
  de: "Deutsch", it: "Italiano", ar: "العربية", hi: "हिन्दी", zh: "中文", ja: "日本語",
  ko: "한국어", sw: "Kiswahili", ha: "Hausa", ig: "Igbo", yo: "Yorùbá",
} as const;
export type TranslationLanguage = keyof typeof translationLanguages;
export type TranslationPolicy = { mode: "pilot" | "premium" | "off"; entitled: boolean };
export type TranslatedOffer = {language: TranslationLanguage; name: string; items: Record<string,string>};
