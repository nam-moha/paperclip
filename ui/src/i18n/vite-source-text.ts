import fs from "node:fs";
import { parseSync } from "oxc-parser";
import type { Plugin } from "vite";

/**
 * Fork-only: translates hard-coded English at build time, so upstream files stay
 * untouched and rebases stay clean. Literals in JSX text, user-facing props and
 * sentence-like strings become lookups in ./source-text/<locale>.json, keyed by
 * the English text. Text without an entry stays in English.
 */

type Node = { type: string; start: number; end: number; [key: string]: any };
type Edit = { start: number; end: number; text: string };

const TEXT_PROPS = new Set(
  ("label title placeholder aria-label ariaLabel aria-description aria-roledescription aria-valuetext description message alt tooltip " +
    "badgeLabel emptyMessage heading subtitle hint confirmLabel cancelLabel helpText body surfaceLabel detail text " +
    "searchPlaceholder emptyLabel emptyText eyebrow caption summary subheading headline note helper actionLabel buttonLabel " +
    "displayName reason error warning copy cta footer legend textBadge pendingLabel submitLabel loadingLabel triggerLabel unit").split(" "),
);
// Arguments of these calls are compared, sent or logged, never shown.
const DATA_CALL =
  /(^|\.)(t|includes|startsWith|endsWith|indexOf|split|replace|replaceAll|match|test|has|get|set|getItem|setItem|querySelector|querySelectorAll|closest|getAttribute|setAttribute|cn|clsx|cva|require|mutate|mutateAsync|debug|log|warn|info|captureException|captureMessage|define|append|matchMedia|mark|measure)$|(Api|api|client|console|performance)\.[\w.]+$|^(fetch|matchesText)$/;
const PASS_THROUGH = new Set([
  "ConditionalExpression", "LogicalExpression", "ParenthesizedExpression", "TSAsExpression",
  "TSSatisfiesExpression", "TSNonNullExpression", "JSXExpressionContainer",
]);
// HTML elements whose children must stay plain text.
const TEXT_ONLY_ELEMENTS = new Set(["option", "title", "textarea"]);
const SKIPPED_ELEMENTS = new Set(["style", "script", "code", "pre", "kbd"]);
export const SKIPPED_FILES =
  /\.(test|stories|d)\.|\/(test|tests|fixtures|storybook|i18n|design-sandbox|__tests__)\/|DesignGuide|DesignSandbox|UxLab|Perf\.tsx|fixtures?\.tsx?$|\/lib\/vite-|csp-bootstrap|(setup|onboarding)-prompt\.ts|(GitHub|Slack)SetupPrompt\.tsx|aggregator-app-setup|agent-configuration-yaml/;

const hasWords = (text: string) => /\p{L}{2,}/u.test(text.replace(/\{\d+\}/g, ""));
const normalize = (text: string) => text.replace(/\s+/g, " ").trim();
const isCount = (text: string) => /^(\{0\}|\d+) [a-z]{3,}/.test(text) && !/\b(auto|solid|dashed)\b|px|rem|\dfr/.test(text);
const isAge = (text: string) => /^just now$|^\{0\} ?[a-z]+ ago$|^in \{0\} ?[a-z]+$/.test(text);
const isSentence = (text: string) => isCount(text) || isAge(text) || /^[A-Z][\p{L}’']*[ ,.:…]/u.test(text) && /\s/.test(text.trim());
const isLabel = (text: string) => /^[A-Z][a-z]+$/.test(text) || isSentence(text);

/** Same whitespace rules the JSX compiler applies to text. */
function jsxText(raw: string) {
  const lines = raw.split(/\r\n|\n|\r/);
  return decodeEntities(
    lines
      .map((line, index) => {
        let out = line.replace(/\t/g, " ");
        if (index > 0) out = out.replace(/^ +/, "");
        if (index < lines.length - 1) out = out.replace(/ +$/, "");
        return out;
      })
      .filter(Boolean)
      .join(" "),
  );
}
const ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”",
  hellip: "…", mdash: "—", ndash: "–", middot: "·", rarr: "→", larr: "←", times: "×", bull: "•", copy: "©",
  rsaquo: "›", lsaquo: "‹", check: "✓", ensp: "\u2002", emsp: "\u2003", thinsp: "\u2009", zwnj: "\u200c", darr: "↓", uarr: "↑",
};
/** Fails the build on an entity missing from the table, rather than showing it raw. */
function decodeEntities(text: string) {
  return text.replace(/&(#x?[\da-f]+|\w+);/gi, (whole, name: string) => {
    if (name[0] === "#") return String.fromCodePoint(name[1]?.toLowerCase() === "x" ? parseInt(name.slice(2), 16) : Number(name.slice(1)));
    if (!(name in ENTITIES)) throw new Error(`Add ${whole} to ENTITIES in vite-source-text.ts`);
    return ENTITIES[name]!;
  });
}

function children(node: Node): Node[] {
  const out: Node[] = [];
  for (const [key, value] of Object.entries(node)) {
    if (key === "parent" || !value || typeof value !== "object") continue;
    for (const child of Array.isArray(value) ? value : [value]) {
      if (child && typeof child.type === "string" && typeof child.start === "number") out.push(child);
    }
  }
  return out;
}

const isString = (node: Node) => node.type === "Literal" && typeof node.value === "string";
const isConcat = (node: Node): boolean =>
  node.type === "BinaryExpression" && node.operator === "+" && [node.left, node.right].some((side) => isText(side));
const isText = (node: Node): boolean => isString(node) || node.type === "TemplateLiteral" || isConcat(node);
/** Literal pieces and inserted values of a string, a template or a `"a" + b` chain, in order. */
function pieces(node: Node): Array<string | Node> {
  if (isString(node)) return [node.value];
  if (node.type === "TemplateLiteral") {
    return node.quasis.flatMap((quasi: Node, index: number) => [quasi.value.cooked, ...(index < node.expressions.length ? [node.expressions[index]] : [])]);
  }
  return isConcat(node) ? [...pieces(node.left), ...pieces(node.right)] : [node];
}
const insertedValues = (node: Node) => pieces(node).filter((piece): piece is Node => typeof piece !== "string");
function literalText(node: Node): string {
  let index = 0;
  return pieces(node).map((piece) => (typeof piece === "string" ? piece : `{${index++}}`)).join("");
}

/** Finds every translatable text of a module and the edits that translate it. */
export function sourceTextEdits(file: string, code: string) {
  const { program, errors } = parseSync(file, code);
  if (errors.length) throw new Error(`${file}: ${errors[0]!.message}`);
  const edits: Edit[] = [];
  const texts = new Set<string>();
  const compared = new Set<string>();
  const insertedWords = new Set<Node>();

  // Line breaks inside a replaced range are kept, so reported line numbers stay right.
  const replace = (start: number, end: number, text: string) =>
    edits.push({ start, end, text: text + "\n".repeat(code.slice(start, end).split("\n").length - 1) });

  const call = (name: string, key: string) => `${name}(${JSON.stringify(key)}`;

  // `{count === 1 ? "task is" : "tasks are"}` inside a translated sentence. Plural endings
  // ("s", "es", "ies") are left alone; translations drop those placeholders.
  function markInsertedWords(value: Node) {
    if (value.type === "ConditionalExpression") [value.consequent, value.alternate].forEach(markInsertedWords);
    else if (value.type === "ParenthesizedExpression") markInsertedWords(value.expression);
    else if (value.type === "LogicalExpression") markInsertedWords(value.right);
    else if (isText(value) && /\p{L}{3,}/u.test(literalText(value)) && !/^ies$|\{\{/.test(literalText(value))) insertedWords.add(value);
  }

  function lookup(node: Node, wrapInBraces: boolean) {
    const key = normalize(literalText(node));
    texts.add(key);
    const [open, close] = wrapInBraces ? ["{", "}"] : ["", ""];
    const raw = JSON.stringify(literalText(node));
    const expressions = insertedValues(node);
    if (!expressions.length) {
      replace(node.start, node.end, `${open}__tx(${raw})${close}`);
      return;
    }
    expressions.forEach(markInsertedWords);
    replace(node.start, expressions[0]!.start, `__tx(${raw}, [(`);
    expressions.slice(1).forEach((expression, index) => replace(expressions[index]!.end, expression.start, "), ("));
    replace(expressions.at(-1)!.end, node.end, ")])");
  }

  function jsxChildren(node: Node, tag: string) {
    const parts = (node.children as Node[]).filter(
      (child) =>
        !(child.type === "JSXExpressionContainer" && child.expression.type === "JSXEmptyExpression") &&
        !(child.type === "JSXText" && jsxText(child.value ?? child.raw) === ""),
    );
    if (parts.some((child) => child.type === "JSXSpreadChild")) return;
    // An icon glued to the text ("{icon}Save") is not part of the sentence.
    const isElement = (part: Node) =>
      part.type === "JSXElement" || (part.type === "JSXExpressionContainer" && /^(Conditional|Logical)/.test(part.expression.type) && code.slice(part.start, part.end).includes("<"));
    const isSolid = (part: Node | undefined, edge: RegExp) => part?.type === "JSXText" && edge.test(jsxText(part.value ?? part.raw));
    while (parts.length && isElement(parts[0]!) && (isElement(parts[1] ?? parts[0]!) || isSolid(parts[1], /^\S/))) parts.shift();
    while (parts.length && isElement(parts.at(-1)!) && (isElement(parts.at(-2) ?? parts.at(-1)!) || isSolid(parts.at(-2), /\S$/))) parts.pop();
    const values: Node[] = [];
    let key = "";
    for (const part of parts) {
      if (part.type === "JSXText") key += jsxText(part.value ?? part.raw);
      else if (part.type === "JSXExpressionContainer" && isString(part.expression) && !part.expression.value.trim()) key += part.expression.value;
      else {
        key += `{${values.length}}`;
        values.push(part.type === "JSXExpressionContainer" ? part.expression : part);
      }
    }
    if (!hasWords(key) || !parts.length) return;
    texts.add(normalize(key));
    values.forEach(markInsertedWords);
    const start = parts[0]!.start;
    const end = parts.at(-1)!.end;
    const fn = TEXT_ONLY_ELEMENTS.has(tag) || !values.length ? "__tx" : "__txn";
    if (!values.length) return replace(start, end, `{${call(fn, key)})}`);
    replace(start, values[0]!.start, `{${call(fn, key)}, [(`);
    values.slice(1).forEach((value, index) => replace(values[index]!.end, value.start, "), ("));
    replace(values.at(-1)!.end, end, ")])}");
  }

  function visit(node: Node, ancestors: Node[]) {
    if (/^(Import|ExportAll)/.test(node.type)) return;
    if (/^TS/.test(node.type) && !PASS_THROUGH.has(node.type) && !/^TS(Enum|Module|Export)/.test(node.type)) return;
    // Prompts the user hands to another AI stay in English.
    const functionName: string = (node.type === "FunctionDeclaration" && node.id?.name) || (node.type === "VariableDeclarator" && node.id.name) || "";
    if (/^(build|create)\w*Prompt$/.test(functionName)) return;
    if (node.type === "JSXElement" || node.type === "JSXFragment") {
      const tag = node.openingElement ? code.slice(node.openingElement.name.start, node.openingElement.name.end) : "";
      if (SKIPPED_ELEMENTS.has(tag)) {
        if (node.openingElement) visit(node.openingElement, [...ancestors, node]);
        return;
      }
      jsxChildren(node, tag);
    }
    if (isText(node) && (insertedWords.has(node) || eligible(node, ancestors))) {
      lookup(node, ancestors.at(-1)!.type === "JSXAttribute");
      // The literal pieces are replaced as one; only the inserted values can hold more text.
      for (const value of insertedValues(node)) visit(value, [...ancestors, node]);
      return;
    }
    for (const child of children(node)) visit(child, [...ancestors, node]);
  }

  function eligible(node: Node, ancestors: Node[]): boolean {
    const text = literalText(node);
    if (!hasWords(text) || compared.has(text) || text.includes("{{") || /^[\w-]+\/|:\/\/|^[a-z_]+[._-][a-z]|className|\bvar\(--/.test(text)) return false;
    let index = ancestors.length - 1;
    let child = node;
    while (index >= 0 && PASS_THROUGH.has(ancestors[index]!.type)) {
      const parent = ancestors[index]!;
      if (parent.type === "ConditionalExpression" && parent.test === child) return false;
      child = parent;
      index -= 1;
    }
    const parent = ancestors[index];
    if (!parent) return false;
    // Object literals and arrays handed to an API or a cache are data, however they are nested.
    for (let i = index; i >= 0; i -= 1) {
      const ancestor = ancestors[i]!;
      if (/Function|^JSX/.test(ancestor.type)) break;
      if (ancestor.type === "CallExpression" && DATA_CALL.test(code.slice(ancestor.callee.start, ancestor.callee.end).replace(/\?/g, ""))) return false;
      if (ancestor.type === "TaggedTemplateExpression") return false;
    }
    if (parent.type === "JSXAttribute") {
      const name = code.slice(parent.name.start, parent.name.end);
      if (/^(className|class|id|key|to|href|src|pattern|style|value)$/.test(name) && !(name === "value" && isSentence(text))) return false;
      return TEXT_PROPS.has(name) || isSentence(text) || (/(label|title|text|message|description|placeholder|note|action)$/i.test(name) && isLabel(text));
    }
    if (parent.type === "JSXElement" || parent.type === "JSXFragment") return isLabel(text) || /\s/.test(text.trim());
    if (parent.type === "Property") {
      if (parent.key === child) return false;
      const name = String(parent.key.name ?? parent.key.value ?? "");
      if (/^(className|class|prompt|id|key|name|value|instructions|command|url|href|pattern)$/i.test(name)) return false;
      return TEXT_PROPS.has(name) || isLabel(text);
    }
    if (parent.type === "BinaryExpression" || parent.type === "SwitchCase" || parent.type === "MemberExpression") return false;
    if (parent.type === "ReturnStatement" || parent.type === "ArrowFunctionExpression") return isLabel(text);
    return isSentence(text);
  }

  const collectCompared = (node: Node) => {
    const add = (candidate: Node | undefined) => candidate && isText(candidate) && compared.add(literalText(candidate));
    if (node.type === "BinaryExpression" && /^[!=]==?$/.test(node.operator)) { add(node.left); add(node.right); }
    if (node.type === "SwitchCase") add(node.test);
    children(node).forEach(collectCompared);
  };
  collectCompared(program as unknown as Node);
  visit(program as unknown as Node, []);
  return { edits, texts };
}

export function translateSource(file: string, code: string) {
  const { edits } = sourceTextEdits(file, code);
  if (!edits.length) return null;
  edits.sort((a, b) => a.start - b.start || a.end - b.end);
  let out = "";
  let at = 0;
  for (const edit of edits) {
    if (edit.start < at) throw new Error(`${file}: overlapping translation edits at offset ${edit.start}`);
    out += code.slice(at, edit.start) + edit.text;
    at = edit.end;
  }
  return `${out}${code.slice(at)}\nimport { __tx, __txn } from "@/i18n/source-text";\n`;
}

export function sourceTextPlugin(): Plugin {
  return {
    name: "paperclip-source-text",
    enforce: "pre",
    transform(code, id) {
      const file = id.split("?")[0]!;
      if (id.includes("?raw") || !/\/ui\/src\/.*\.tsx?$/.test(file) || SKIPPED_FILES.test(file)) return null;
      // Read by the service worker and other non-page bundles too: only touch what has text.
      const output = translateSource(file, code);
      return output === null ? null : { code: output, map: null };
    },
  };
}

/** Every translatable text under a directory, for scripts/i18n-missing.mjs. */
export function collectSourceTexts(files: string[]) {
  const found = new Map<string, string>();
  for (const file of files) {
    if (!/\.tsx?$/.test(file) || SKIPPED_FILES.test(file)) continue;
    for (const text of sourceTextEdits(file, fs.readFileSync(file, "utf8")).texts) if (!found.has(text)) found.set(text, file);
  }
  return found;
}
