# API description (OpenAPI)

`docs/openapi.json` is an OpenAPI 3.1 description of every route under `/api`. It is built from the code, so it can't drift:

- **Paths and methods** come from the `route.ts` files and the `GET`/`POST`/`PUT`/`PATCH`/`DELETE` handlers they export.
- **Who may call a route** comes from `ROUTE_ACCESS` in `src/lib/rbac.ts` (see `docs/rbac.md`), shown as `x-access` and as the security schemes: web session cookie, mobile Bearer token, partner API key, `CRON_SECRET` or `METRICS_TOKEN`.
- **Descriptions** come from the first comment in each route file.

Rebuild it after adding or changing a route:

```bash
npm run openapi
```

`tests/unit/openapi.test.ts` fails in CI when the file is out of date, when a route is missing from the access table, or when a route marked public asks for sign-in (or the other way round).

To browse it, load the file into any OpenAPI viewer, such as Swagger Editor or Redocly, or import it into Postman.

## What it doesn't cover yet

Request and response bodies are listed as plain JSON objects. The real shapes are the Zod schemas inside each route file, which aren't exported. Exporting them and turning them into JSON Schema (Zod 4 has `z.toJSONSchema`) is the next step.
