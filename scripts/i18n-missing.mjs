#!/usr/bin/env node
// Lists keys present in ui/src/i18n/locales/en.json but missing from another locale.
// With --source: English text in ui/src (translated at build time) that is missing from
// ui/src/i18n/source-text/<locale>.json; --prune also drops entries no longer used.
// Usage: node scripts/i18n-missing.mjs [locale=vi] [--json] [--source [--prune]]
//   --json prints the missing subtree with English values, ready to translate and merge.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const asJson = args.includes("--json");
const locale = args.find((arg) => !arg.startsWith("--")) ?? "vi";

if (args.includes("--source")) {
  const { collectSourceTexts } = await import("../ui/src/i18n/vite-source-text.ts");
  const root = fileURLToPath(new URL("../", import.meta.url));
  const files = execFileSync("git", ["ls-files", "ui/src"], { cwd: root, encoding: "utf8", maxBuffer: 1e8 }).trim().split("\n");
  const used = collectSourceTexts(files.map((file) => root + file));
  const path = `${root}ui/src/i18n/source-text/${locale}.json`;
  const dictionary = JSON.parse(readFileSync(path, "utf8"));
  const untranslated = [...used.keys()].filter((text) => !(text in dictionary));
  const stale = Object.keys(dictionary).filter((text) => !used.has(text));
  if (args.includes("--prune")) {
    for (const text of stale) delete dictionary[text];
    writeFileSync(path, `${JSON.stringify(dictionary, null, 2)}\n`);
  }
  if (asJson) console.log(JSON.stringify(Object.fromEntries(untranslated.map((text) => [text, text])), null, 2));
  else for (const text of untranslated) console.log(`${used.get(text).slice(root.length)}\t${text}`);
  console.error(`${untranslated.length} text(s) missing from source-text/${locale}.json, ${stale.length} unused`);
  process.exit(0);
}

const dir = new URL("../ui/src/i18n/locales/", import.meta.url);
const read = (name) => JSON.parse(readFileSync(fileURLToPath(new URL(`${name}.json`, dir)), "utf8"));

const en = read("en");
const target = read(locale);
// Plural forms the locale does not use (e.g. `_one` for Vietnamese) are not missing.
const pluralForms = new Set(new Intl.PluralRules(locale).resolvedOptions().pluralCategories);
const unusedPlural = (key) => {
  const form = key.match(/_(zero|one|two|few|many|other)$/)?.[1];
  return Boolean(form) && !pluralForms.has(form);
};

function missing(english, candidate, path = []) {
  const out = [];
  for (const [key, value] of Object.entries(english)) {
    const child = candidate?.[key];
    if (value && typeof value === "object") out.push(...missing(value, child, [...path, key]));
    else if (typeof child !== "string" && !unusedPlural(key)) out.push([[...path, key], value]);
  }
  return out;
}

const result = missing(en, target);
if (asJson) {
  const tree = {};
  for (const [path, value] of result) {
    let node = tree;
    for (const key of path.slice(0, -1)) node = node[key] ??= {};
    node[path.at(-1)] = value;
  }
  console.log(JSON.stringify(tree, null, 2));
} else {
  for (const [path, value] of result) console.log(`${path.join(".")}\t${value}`);
  console.error(`${result.length} key(s) missing from ${locale}.json`);
}
