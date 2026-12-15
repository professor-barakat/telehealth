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

## Request bodies

Every route that checks its JSON body keeps the Zod schema in a `schema.ts` next to `route.ts`, and exports them as `bodies` by method:

```ts
// src/app/api/imaging-orders/schema.ts
export const ImagingOrderBody = z.object({ ... });
export const bodies = { POST: ImagingOrderBody };
```

The route imports the schema from `./schema` and parses with it. `scripts/openapi.ts` turns each one into JSON Schema with `z.toJSONSchema` (the input shape, before defaults and transforms), so 62 operations now show their exact fields, limits and enums. A schema shared with the server lives in `src/lib/schemas/` instead, because `schema.ts` may import only from `src/lib` and `zod`.

A test fails if a route parses `await req.json()` with a schema that the description doesn't show, so a new route can't be left out.

## What it doesn't cover yet

Response bodies are listed as plain JSON objects. A few routes hand the body straight to a server function that checks it there (device registration, front-desk booking, webhooks, payment callbacks); those show a plain object too.
