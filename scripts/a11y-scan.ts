// T-108: finds controls that a screen reader would announce with no name.
// - Buttons and links whose content is only an icon, with no aria-label, aria-labelledby or title.
//   ESLint's jsx-a11y rules can't see this, because an icon component looks like any other child.
// - Form fields (input, select, textarea) with no label: not inside <label> or <Field>, no id that
//   a label points at, and no aria-label. A placeholder is not a label: it disappears as you type.
// Run by tests/unit/a11y.test.ts, and by hand with `npx tsx scripts/a11y-scan.ts`.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";

export interface Finding { file: string; line: number; tag: string }

const NAMED = new Set(["aria-label", "aria-labelledby", "title"]);
const CLICKABLE = new Set(["button", "a", "Link", "Button"]);
const FIELDS = new Set(["input", "select", "textarea"]);
const LABELLING = new Set(["label", "Field"]);
const NO_LABEL_NEEDED = /type=["{]*["'](hidden|submit|button|reset|file)["'}]/;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : p.endsWith(".tsx") ? [p] : [];
  });
}

/** True when a child can give the element a name: text, an expression ({t("…")}), or an element with text. */
function hasName(children: readonly ts.JsxChild[]): boolean {
  return children.some((c) => {
    if (ts.isJsxText(c)) return c.text.trim().length > 0;
    if (ts.isJsxExpression(c)) return !!c.expression;
    if (ts.isJsxElement(c)) {
      const tag = c.openingElement.tagName.getText();
      if (/^[A-Z]/.test(tag) && !tag.includes(".")) return hasName(c.children) || /Text|Label|Trans/.test(tag);
      if (attrs(c.openingElement).has("aria-hidden")) return false;
      if (c.openingElement.attributes.properties.some((p) => ts.isJsxAttribute(p) && p.name.getText() === "className" && /sr-only/.test(p.getText()))) return true;
      return hasName(c.children);
    }
    return false; // self-closing child: an icon or an image
  });
}

function attrs(el: ts.JsxOpeningLikeElement): Set<string> {
  const out = new Set<string>();
  for (const p of el.attributes.properties) {
    if (ts.isJsxAttribute(p)) out.add(p.name.getText());
    else out.add("...spread"); // a spread may carry the name; don't guess
  }
  return out;
}

function insideLabel(n: ts.Node): boolean {
  for (let p = n.parent; p; p = p.parent) if (ts.isJsxElement(p) && LABELLING.has(p.openingElement.tagName.getText())) return true;
  return false;
}

export function scan(root = "src"): Finding[] {
  const found: Finding[] = [];
  for (const file of files(root)) {
    const text = readFileSync(file, "utf8");
    const src = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const visit = (n: ts.Node) => {
      if (ts.isJsxElement(n) || ts.isJsxSelfClosingElement(n)) {
        const open = ts.isJsxElement(n) ? n.openingElement : n;
        const tag = open.tagName.getText();
        const a = attrs(open);
        if (CLICKABLE.has(tag) && ![...a].some((k) => NAMED.has(k) || k === "...spread")) {
          const named = ts.isJsxElement(n) && hasName(n.children);
          if (!named) found.push({ file, line: src.getLineAndCharacterOfPosition(open.getStart()).line + 1, tag });
        }
        if (FIELDS.has(tag) && !a.has("aria-label") && !a.has("aria-labelledby") && !a.has("...spread") && !NO_LABEL_NEEDED.test(open.getText())) {
          const idAttr = open.attributes.properties.find((p) => ts.isJsxAttribute(p) && p.name.getText() === "id");
          const id = idAttr && ts.isJsxAttribute(idAttr) && idAttr.initializer && ts.isStringLiteral(idAttr.initializer) ? idAttr.initializer.text : null;
          const labelled = insideLabel(n) || (id !== null && text.includes(`htmlFor="${id}"`));
          if (!labelled) found.push({ file, line: src.getLineAndCharacterOfPosition(open.getStart()).line + 1, tag });
        }
      }
      ts.forEachChild(n, visit);
    };
    visit(src);
  }
  return found;
}

if (process.argv[1]?.endsWith("a11y-scan.ts")) {
  const f = scan();
  for (const x of f) console.log(`${x.file}:${x.line} <${x.tag}> has no accessible name or label`);
  console.log(f.length ? `${f.length} unnamed controls` : "a11y scan: every button, link and form field has a name");
  process.exitCode = f.length ? 1 : 0;
}
