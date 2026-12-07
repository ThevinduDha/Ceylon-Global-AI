export const locales = ["en", "si", "ta"] as const;
export type Locale = (typeof locales)[number];
export const localeCookie = "ceylon-locale";

export function isLocale(value: unknown): value is Locale {
  return locales.some((locale) => locale === value);
}

export function resolveLocale(value: unknown): Locale {
  return isLocale(value) ? value : "en";
}
