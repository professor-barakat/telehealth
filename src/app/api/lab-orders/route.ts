import { z } from "zod";
import { handle, ok } from "@/server/http";
import { requireUser } from "@/server/auth";
import { createLabOrder, getLabOrder, listLabOrders } from "@/server/labs";

export const GET = handle(async (req: Request) => {
  const user = await requireUser("patient", "doctor", "lab");
  const q = new URL(req.url).searchParams;
  return ok(await listLabOrders(user, { status: q.get("status") ?? undefined, patientId: q.get("patientId") ?? undefined, date: q.get("date") ?? undefined }));
});

const Body = z.object({
  patientId: z.string().optional(),
  appointmentId: z.string().optional(),
  clinicalNotes: z.string().max(1000).optional(),
  tests: z.array(z.object({ code: z.string().min(1), name: z.string().optional() })).min(1).max(30),
});

export const POST = handle(async (req: Request) => {
  const user = await requireUser("patient", "doctor");
  const order = await createLabOrder(user, Body.parse(await req.json()));
  return ok(await getLabOrder(user, order.id), { status: 201 });
});
