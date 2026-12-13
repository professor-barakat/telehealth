# Security testing in CI (T-074)

The `security` job in `.github/workflows/ci.yml` runs on every push and pull request, next to the normal checks. It needs no outside service or paid scanner.

| Step | Command | What fails the build |
|---|---|---|
| Static scan | `npm run security:scan` | `eval`, unsafe raw SQL, `dangerouslySetInnerHTML`, starting programs from the app, `Math.random` in server code, cookies set without the safe options, turning TLS checks off, and committed secrets (Anthropic, AWS, GitHub, Slack keys, private keys). |
| Dependency audit | `npm run security:audit` | Any high or critical advisory in production dependencies that isn't in `security/audit-allowlist.json` with a reason and a review date, or whose review date has passed. |
| Dynamic scan | `npm run security:dast -- <url>` | Against the built app: any signed-in route that answers an anonymous or forged-token call with anything but 401, 403 or 405; missing security headers; missing `API-Version` on `/api/v1`. The route list comes from `src/lib/rbac.ts`, so new routes are covered automatically. |

Next to these, the normal test suite already checks the role table against every route (`tests/unit/rbac.test.ts`), sign-in lockout, 2FA, signed webhooks and callbacks, audit-log tampering and the encryption of national IDs.

A reviewed exception in code is written on the line, or the line above, as `// security-scan: allow <rule> <reason>`.

## Not covered here

- A full DAST crawl (OWASP ZAP) and a penetration test need a staging server: T-064 and T-129.
- GitHub code scanning (CodeQL) needs GitHub Advanced Security on a private repository. When the repository is public or the plan includes it, add the standard CodeQL workflow.
