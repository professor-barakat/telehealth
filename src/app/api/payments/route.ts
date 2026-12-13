// T-070: start a payment (patient) and list payments (patient: own; admin: all).
import { z } from "zod";
import { db } from "@/server/db";
import { handle, ok } from "@/server/http";
import { requireUser } from "@/server/auth";
import { startPayment } from "@/server/payments";

const Body = z.object({ kind: z.enum(["appointment", "lab_order"]), refId: z.string().min(1) });

export const POST = handle(async (req: Request) => {
  const user = await requireUser("patient");
  const b = Body.parse(await req.json());
  const { payment, checkoutUrl } = await startPayment(user.patientId!, b.kind, b.refId);
  return ok({ id: payment.id, amountEgp: payment.amountPiasters / 100, status: payment.status, checkoutUrl }, { status: 201 });
});

export const GET = handle(async () => {
  const user = await requireUser("patient", "admin");
  const rows = await db.payment.findMany({
    where: user.role === "patient" ? { patientId: user.patientId! } : {},
    orderBy: { createdAt: "desc" }, take: 200,
    include: { events: { orderBy: { createdAt: "asc" }, select: { type: true, amountPiasters: true, createdAt: true, note: true } } },
  });
  return ok(rows);
});
