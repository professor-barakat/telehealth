import { handle, ok } from "@/server/http";
import { requireUser } from "@/server/auth";
import { createImagingOrder, listImagingOrders } from "@/server/imaging";
import { ImagingOrderBody } from "./schema";

export const GET = handle(async (req: Request) => {
  const user = await requireUser("patient", "doctor");
  const q = new URL(req.url).searchParams;
  return ok(await listImagingOrders(user, { patientId: q.get("patientId") ?? undefined, status: q.get("status") ?? undefined }));
});

export const POST = handle(async (req: Request) => {
  const user = await requireUser("doctor");
  return ok(await createImagingOrder(user, ImagingOrderBody.parse(await req.json())), { status: 201 });
});
