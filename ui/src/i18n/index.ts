import i18n, { type InitOptions, type TOptions } from "i18next";
import { initReactI18next, useTranslation as useReactI18nextTranslation } from "react-i18next";

import { DEVICE_STORAGE_KEYS } from "@/lib/device-storage";
import { DEFAULT_LOCALE, i18nextResources, selectableLocales, supportedLocales } from "./locales";

export const LOCALE_STORAGE_KEY = DEVICE_STORAGE_KEYS.locale;

/** Picks a stored choice first, then the browser's languages, then English. */
export function resolveInitialLocale(
  stored: string | null,
  browserLanguages: readonly string[],
  available: readonly string[] = selectableLocales,
): string {
  if (stored && available.includes(stored)) return stored;
  for (const language of browserLanguages) {
    const lower = language.toLowerCase();
    const exact = available.find((locale) => locale.toLowerCase() === lower);
    if (exact) return exact;
    const base = available.find((locale) => locale.toLowerCase() === lower.split(/[-_]/)[0]);
    if (base) return base;
  }
  return DEFAULT_LOCALE;
}

function readInitialLocale() {
  if (typeof window === "undefined") return DEFAULT_LOCALE;
  try {
    return resolveInitialLocale(
      window.localStorage.getItem(LOCALE_STORAGE_KEY),
      window.navigator.languages ?? [window.navigator.language],
    );
  } catch {
    return DEFAULT_LOCALE; // storage blocked by privacy settings
  }
}

const i18nextOptions: InitOptions = {
  resources: i18nextResources,
  lng: readInitialLocale(),
  fallbackLng: DEFAULT_LOCALE,
  supportedLngs: supportedLocales,
  defaultNS: "translation",
  interpolation: { escapeValue: false },
  returnObjects: false,
  initAsync: false,
};

void i18n.use(initReactI18next).init(i18nextOptions).catch((error: unknown) => {
  console.error("Failed to initialize i18next", error);
});

if (typeof document !== "undefined") {
  document.documentElement.lang = i18n.language;
  i18n.on("languageChanged", (locale) => {
    document.documentElement.lang = locale;
  });
}

export function setLocale(locale: string) {
  if (!selectableLocales.includes(locale)) return;
  try {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  } catch {
    // the choice still applies for this session
    void i18n.changeLanguage(locale);
    return;
  }
  void i18n.changeLanguage(locale);
  // Text translated at build time is read once, when modules load (see source-text.ts).
  if (import.meta.env.MODE !== "test") window.location.reload();
}

/** The locale's own name for itself, e.g. "Tiếng Việt". */
export function localeDisplayName(locale: string) {
  const name = new Intl.DisplayNames([locale], { type: "language" }).of(locale) ?? locale;
  return name.charAt(0).toLocaleUpperCase(locale) + name.slice(1);
}

export function t(key: string, options: TOptions = {}) {
  return i18n.t(key, options);
}

export const useTranslation = useReactI18nextTranslation;
export { i18n, selectableLocales };
