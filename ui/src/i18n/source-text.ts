import { createElement, Fragment, type ReactNode } from "react";
import { i18n } from "./index";

// Loaded before any module that shows text runs, because many labels are
// module-level constants. Switching language therefore reloads the page.
const dictionaries = import.meta.glob<Record<string, string>>("./source-text/*.json", { import: "default" });
const load = dictionaries[`./source-text/${i18n.language}.json`];
const dictionary: Record<string, string> = load ? await load().catch(() => ({})) : {};

function translate(text: string) {
  const translated = dictionary[text.replace(/\s+/g, " ").trim()];
  if (!translated) return text;
  return text.match(/^\s*/)![0] + translated + text.match(/\s*$/)![0];
}

/** Plain text; `{0}`, `{1}`… take the given values. */
export function __tx(text: string, values: unknown[] = []): string {
  return translate(text).replace(/\{(\d+)\}/g, (whole, index) => (Number(index) < values.length ? String(values[Number(index)]) : whole));
}

/** Text mixed with elements; the translation may reorder them. */
export function __txn(text: string, values: ReactNode[]): ReactNode {
  const parts = translate(text).split(/\{(\d+)\}/).map((part, index) => (index % 2 ? values[Number(part)] : part));
  return createElement(Fragment, null, ...parts);
}
