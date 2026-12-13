import { capabilityStatement } from "@/lib/fhir/export";
import { fhirJson } from "../respond";

export const GET = (req: Request) => fhirJson(capabilityStatement(new URL("/api/fhir", req.url).toString()));
