import type { Resource } from "i18next";

import { assertValidLocaleMessages } from "./locale-validation";

export const DEFAULT_LOCALE = "en" as const;

const localeModules = import.meta.glob("./locales/*.json", {
  eager: true,
  import: "default",
}) as Record<string, unknown>;

export const localeMessages = Object.fromEntries(
  Object.entries(localeModules).map(([path, messages]) => {
    const locale = path.match(/\/([A-Za-z0-9_-]+)\.json$/)?.[1];
    if (!locale) {
      throw new Error(`Invalid locale file path: ${path}`);
    }
    return [locale, messages];
  }),
);

if (!(DEFAULT_LOCALE in localeMessages)) {
  throw new Error(`Missing default locale messages for ${DEFAULT_LOCALE}`);
}

for (const [locale, messages] of Object.entries(localeMessages)) {
  try {
    assertValidLocaleMessages(messages);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Invalid ${locale} locale messages: ${message}`);
  }
}

export const supportedLocales = Object.keys(localeMessages);

function countLeaves(value: unknown): number {
  if (typeof value === "string") return 1;
  if (!value || typeof value !== "object") return 0;
  return Object.values(value).reduce<number>((sum, child) => sum + countLeaves(child), 0);
}

// Locale files may be partial (missing keys fall back to English). Only offer a
// locale in the picker once at least half of the English strings are translated.
const englishLeafCount = countLeaves(localeMessages[DEFAULT_LOCALE]);
export const selectableLocales = supportedLocales.filter(
  (locale) => locale === DEFAULT_LOCALE || countLeaves(localeMessages[locale]) * 2 >= englishLeafCount,
);

export const i18nextResources: Resource = Object.fromEntries(
  Object.entries(localeMessages).map(([locale, messages]) => [locale, { translation: messages }]),
) as Resource;

export type SupportedLocale = keyof typeof localeMessages;
