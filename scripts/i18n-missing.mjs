#!/usr/bin/env node
// Lists keys present in ui/src/i18n/locales/en.json but missing from another locale.
// Usage: node scripts/i18n-missing.mjs [locale=vi] [--json]
//   --json prints the missing subtree with English values, ready to translate and merge.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const asJson = args.includes("--json");
const locale = args.find((arg) => !arg.startsWith("--")) ?? "vi";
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
