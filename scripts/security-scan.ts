// T-074: static security checks that run in CI with no extra tools. Fails the build on a finding.
// Each rule has a reason; a line can opt out with a comment "security-scan: allow <rule> <why>".
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { execSync } from "node:child_process";

interface Rule { id: string; why: string; files: RegExp; pattern: RegExp; unless?: RegExp }

export const RULES: Rule[] = [
  { id: "no-eval", why: "runs text as code", files: /^src\/.*\.tsx?$/, pattern: /\beval\s*\(|new Function\s*\(/ },
  { id: "no-raw-sql-unsafe", why: "SQL built from strings can be injected; use tagged $queryRaw", files: /^src\/.*\.tsx?$/, pattern: /\$(query|execute)RawUnsafe\s*\(/ },
  { id: "no-inner-html", why: "renders HTML that may carry a script", files: /^src\/.*\.tsx$/, pattern: /dangerouslySetInnerHTML/ },
  { id: "no-child-process", why: "the web app must not start programs", files: /^src\/(app|server|lib)\/.*\.tsx?$/, pattern: /from ["']node:child_process["']|require\(["'](node:)?child_process["']\)/ },
  { id: "crypto-random", why: "codes, tokens and IDs need crypto randomness", files: /^src\/(server|lib)\/.*\.ts$/, pattern: /Math\.random\(/ },
  { id: "cookie-options", why: "cookies must be httpOnly, secure and sameSite (cookieOpts)", files: /^src\/.*\.ts$/, pattern: /\.set\(\s*[A-Z_]+_COOKIE\s*,/, unless: /cookieOpts\(/ },
  { id: "no-tls-off", why: "turns off certificate checks", files: /\.(ts|tsx|js|mjs|ya?ml)$/, pattern: /NODE_TLS_REJECT_UNAUTHORIZED|rejectUnauthorized:\s*false/ },
  // secrets that must never be committed
  { id: "secret-anthropic", why: "API key", files: /./, pattern: /sk-ant-[A-Za-z0-9_-]{20,}/ },
  { id: "secret-aws", why: "AWS access key", files: /./, pattern: /AKIA(?![0-9A-Z]{9}EXAMPLE)[0-9A-Z]{16}/ }, // AWS's published example key (…EXAMPLE) is not a secret
  { id: "secret-github", why: "GitHub token", files: /./, pattern: /gh[pousr]_[A-Za-z0-9]{36}/ },
  { id: "secret-slack", why: "Slack token", files: /./, pattern: /xox[abpr]-[A-Za-z0-9-]{10,}/ },
  { id: "secret-private-key", why: "private key", files: /./, pattern: /-----BEGIN (RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/ },
];

const SKIP = /^(node_modules|\.next|src\/generated|prisma\/.*\.db|sample-data\/.*\.(dcm|zip))/;

export function scanText(path: string, text: string): { rule: string; path: string; line: number; text: string }[] {
  const out: { rule: string; path: string; line: number; text: string }[] = [];
  const lines = text.split("\n");
  for (const r of RULES) {
    if (!r.files.test(path)) continue;
    lines.forEach((l, i) => {
      if (!r.pattern.test(l)) return;
      if (r.unless && r.unless.test(l)) return;
      if (new RegExp(`security-scan: allow ${r.id}\\b`).test(l) || (i > 0 && new RegExp(`security-scan: allow ${r.id}\\b`).test(lines[i - 1]))) return;
      out.push({ rule: r.id, path, line: i + 1, text: l.trim().slice(0, 120) });
    });
  }
  return out;
}

function trackedFiles(root: string): string[] {
  try {
    return execSync("git ls-files --cached --others --exclude-standard", { cwd: root, encoding: "utf8" }).split("\n").filter(Boolean);
  } catch {
    const walk = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
    return walk(root).map((p) => relative(root, p));
  }
}

if (process.argv[1]?.endsWith("security-scan.ts")) {
  const root = process.cwd();
  const findings = trackedFiles(root)
    .filter((f) => !SKIP.test(f) && !f.startsWith("scripts/security-scan") && !f.startsWith("tests/unit/security-scan"))
    .flatMap((f) => { try { return scanText(f, readFileSync(join(root, f), "utf8")); } catch { return []; } });
  for (const f of findings) console.log(`${f.path}:${f.line}  [${f.rule}] ${RULES.find((r) => r.id === f.rule)!.why}\n    ${f.text}`);
  console.log(findings.length ? `\n${findings.length} security finding(s).` : "security scan: no findings");
  process.exit(findings.length ? 1 : 0);
}
