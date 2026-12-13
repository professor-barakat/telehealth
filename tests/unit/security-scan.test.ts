import { describe, expect, it } from "vitest";
import { scanText } from "../../scripts/security-scan";

const rules = (path: string, text: string) => scanText(path, text).map((f) => f.rule);

describe("static security scan (T-074)", () => {
  it("flags dangerous code in the app", () => {
    expect(rules("src/server/x.ts", "const v = eval(input);")).toEqual(["no-eval"]);
    expect(rules("src/server/x.ts", "await db.$queryRawUnsafe(`SELECT ${q}`)")).toEqual(["no-raw-sql-unsafe"]);
    expect(rules("src/app/p/page.tsx", "<div dangerouslySetInnerHTML={{ __html: x }} />")).toEqual(["no-inner-html"]);
    expect(rules("src/server/x.ts", 'import { exec } from "node:child_process";')).toEqual(["no-child-process"]);
    expect(rules("src/lib/otp.ts", "const code = Math.floor(Math.random() * 1e6);")).toEqual(["crypto-random"]);
    expect(rules("src/server/x.ts", "jar.set(SESSION_COOKIE, token, { path: '/' });")).toEqual(["cookie-options"]);
    expect(rules("src/server/x.ts", "jar.set(SESSION_COOKIE, token, cookieOpts(60));")).toEqual([]);
  });

  it("finds committed secrets anywhere", () => {
    expect(rules("README.md", `key: sk-ant-${"a".repeat(30)}`)).toEqual(["secret-anthropic"]);
    expect(rules("docs/x.md", "-----BEGIN RSA PRIVATE KEY-----")).toEqual(["secret-private-key"]);
    expect(rules(".env.example", "AWS=AKIAABCDEFGHIJKLMNOP")).toEqual(["secret-aws"]);
  });

  it("lets a reviewed line opt out with a reason, and ignores scripts and tests for app-only rules", () => {
    expect(rules("src/app/p/page.tsx", "<div dangerouslySetInnerHTML={x} /> {/* security-scan: allow no-inner-html sanitized above */}")).toEqual([]);
    expect(rules("src/app/p/page.tsx", "// security-scan: allow no-inner-html sanitized\n<div dangerouslySetInnerHTML={x} />")).toEqual([]);
    expect(rules("tests/unit/x.test.ts", "Math.random()")).toEqual([]);
  });
});

describe("AWS example key", () => {
  it("does not flag the example key from the AWS documentation", () => {
    expect(rules("tests/unit/x.test.ts", 'accessKeyId: "AKIAIOSFODNN7EXAMPLE"')).toEqual([]);
  });
});
