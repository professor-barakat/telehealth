// T-108: every button, link and form field has a name a screen reader can say.
import { describe, expect, it } from "vitest";
import { scan } from "../../scripts/a11y-scan";

describe("accessible names (T-108)", () => {
  it("finds no icon-only button or unlabelled field in src", () => {
    expect(scan("src").map((f) => `${f.file}:${f.line} <${f.tag}>`)).toEqual([]);
  });
});

describe("the scan itself", () => {
  it("catches an icon-only button and a field with only a placeholder, and accepts named ones", async () => {
    const { mkdtempSync, writeFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const { tmpdir } = await import("node:os");
    const dir = mkdtempSync(join(tmpdir(), "a11y-"));
    writeFileSync(join(dir, "Bad.tsx"), `export const A = () => (<div>
      <button onClick={f}><X /></button>
      <input placeholder="Search" />
      <button aria-label="Close"><X /></button>
      <button>{t("save")}</button>
      <label>Name <input /></label>
      <label htmlFor="q">Query</label><input id="q" />
      <input type="hidden" />
    </div>);`);
    expect(scan(dir).map((f) => [f.line, f.tag])).toEqual([[2, "button"], [3, "input"]]);
  });
});
