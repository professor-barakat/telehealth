import { handle, ok } from "@/server/http";
import { requireUser } from "@/server/auth";
import { createLabOrder, getLabOrder, listLabOrders } from "@/server/labs";
import { Body } from "./schema";

export const GET = handle(async (req: Request) => {
  const user = await requireUser("patient", "doctor", "lab");
  const q = new URL(req.url).searchParams;
  return ok(await listLabOrders(user, { status: q.get("status") ?? undefined, patientId: q.get("patientId") ?? undefined, date: q.get("date") ?? undefined }));
});

export const POST = handle(async (req: Request) => {
  const user = await requireUser("patient", "doctor");
  const order = await createLabOrder(user, Body.parse(await req.json()));
  return ok(await getLabOrder(user, order.id), { status: 201 });
});
