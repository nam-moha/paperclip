import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { sourceTextEdits, translateSource } from "./vite-source-text";
import dictionary from "./source-text/vi.json";

const texts = (code: string) => [...sourceTextEdits("ui/src/a.tsx", code).texts];
const placeholders = (text: string) => new Set(text.match(/\{\d+\}/g) ?? []);

describe("source text translation", () => {
  it("finds visible text and joins it with its values", () => {
    expect(texts(`const a = <p title="Open task">Created {date} by <b>{name}</b></p>;`)).toEqual([
      "Created {0} by {1}",
      "Open task",
    ]);
    expect(texts(`const a = <Button>{busy ? <Spinner /> : null}\n  Save &amp; close</Button>;`)).toEqual(["Save & close"]);
    expect(texts("const a = { label: `Paused (${n})`, id: \"Some id\" };")).toEqual(["Paused ({0})"]);
  });

  it("joins concatenated strings without changing arithmetic", () => {
    const code = `const a = "Used " + count + " times. " + \`Last \${when} here\`; const b = left + right + " tasks";`;
    expect(texts(code)).toEqual(["Used {0} times. Last {1} here", "{0} tasks"]);
    expect(translateSource("ui/src/a.tsx", code)).toContain('__tx("{0} tasks", [(left + right)])');
  });

  it("leaves data alone", () => {
    expect(texts(`if (status === "Not found") api.create({ title: "New task" }); t("Some key");`)).toEqual([]);
    expect(texts(`const a = <div className="Flex row"><code>Run this</code></div>;`)).toEqual([]);
    expect(texts(`const r = s === "In review" ? 1 : 2; const x = "In review";`)).toEqual([]);
  });

  it("keeps line numbers and nested edits intact", () => {
    const code = `const a = <p>\n  Hello {ok ? "Yes please" : <b>Not now</b>} friend\n  of mine\n</p>;\nconst z = 1;`;
    const output = translateSource("ui/src/a.tsx", code)!;
    expect(output.split("\n")[4]).toBe("const z = 1;");
    expect(output).toContain('__txn("Hello {0} friend of mine"');
    expect(output).toContain('__tx("Yes please")');
    expect(output).toContain('{__tx("Not now")}');
  });

  it("only uses placeholders the English text has", () => {
    const wrong = Object.entries(dictionary).filter(([english, translated]) =>
      [...placeholders(translated)].some((placeholder) => !placeholders(english).has(placeholder)),
    );
    expect(wrong).toEqual([]);
  });

  it("translates, reorders values and falls back to English", async () => {
    vi.resetModules();
    vi.doMock("./index", () => ({ i18n: { language: "vi" } }));
    const { __tx, __txn } = await import("./source-text");
    const [english, vietnamese] = Object.entries(dictionary).find(([text]) => !text.includes("{"))!;
    expect(__tx(` ${english} `)).toBe(` ${vietnamese} `);
    expect(__tx("Zzz {0} of {1}", [1, 2])).toBe("Zzz 1 of 2");
    expect(renderToStaticMarkup(__txn("Zzz {1}, {0}", ["a", "b"]) as never)).toBe("Zzz b, a");
    vi.doUnmock("./index");
  });
});
