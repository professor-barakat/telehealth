// T-074: dependency check. Fails on any high or critical advisory in production dependencies,
// unless security/audit-allowlist.json lists it with a reason and a date to look at it again.
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";

type Allow = { package: string; reason: string; reviewBy: string };
const allow: Allow[] = JSON.parse(readFileSync("security/audit-allowlist.json", "utf8")).allow;
let report: { vulnerabilities: Record<string, { severity: string; isDirect: boolean }> };
try {
  report = JSON.parse(execSync("npm audit --omit=dev --json", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }));
} catch (e) {
  report = JSON.parse((e as { stdout: string }).stdout); // npm audit exits 1 when it finds anything
}
const today = new Date().toISOString().slice(0, 10);
const bad: string[] = [];
for (const [name, v] of Object.entries(report.vulnerabilities ?? {})) {
  if (!["high", "critical"].includes(v.severity)) continue;
  const a = allow.find((x) => x.package === name);
  if (!a) bad.push(`${name} (${v.severity}): not on the allowlist`);
  else if (a.reviewBy < today) bad.push(`${name} (${v.severity}): allowlist entry expired on ${a.reviewBy}`);
  else console.log(`allowed until ${a.reviewBy}: ${name} (${v.severity}): ${a.reason}`);
}
for (const b of bad) console.log(`FAIL ${b}`);
console.log(bad.length ? `${bad.length} dependency problem(s).` : "dependency audit: ok");
process.exit(bad.length ? 1 : 0);
