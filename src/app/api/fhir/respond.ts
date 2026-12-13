// FHIR answers use the FHIR media type and OperationOutcome for errors.
import { ApiError } from "@/server/http";

export function fhirJson(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/fhir+json; charset=utf-8" } });
}

export function fhirHandle<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A) => {
    try {
      return await fn(...args);
    } catch (e) {
      const status = e instanceof ApiError ? e.status : 500;
      const code = status === 401 ? "login" : status === 403 ? "forbidden" : status === 404 ? "not-found" : "exception";
      const message = e instanceof ApiError ? e.message : "Internal error";
      return fhirJson({ resourceType: "OperationOutcome", issue: [{ severity: "error", code, diagnostics: message }] }, status);
    }
  };
}
