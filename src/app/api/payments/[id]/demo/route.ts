// T-070: the demo checkout. It plays the gateway's part and sends a signed callback, so the
// same callback code runs as with a real gateway. Only exists while PAYMENT_PROVIDER is "fake".
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { db } from "@/server/db";
import { handle, ok, ApiError } from "@/server/http";
import { requireUser } from "@/server/auth";
import { activeProvider, applyGatewayResult, parseFake, signFakeCallback } from "@/server/payments";

const Body = z.object({ outcome: z.enum(["paid", "failed"]) });

export const GET = handle(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const user = await requireUser("patient");
  const { id } = await params;
  const p = await db.payment.findUnique({ where: { id } });
  if (!p || p.patientId !== user.patientId) throw new ApiError(404, "Not found");
  return ok({ id: p.id, kind: p.kind, amountEgp: p.amountPiasters / 100, status: p.status, provider: p.provider });
});

export const POST = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const user = await requireUser("patient"); // sign-in first, so anonymous callers learn nothing
  if (activeProvider() !== "fake") throw new ApiError(404, "Not found");
  const { id } = await params;
  const { outcome } = Body.parse(await req.json());
  const p = await db.payment.findUnique({ where: { id } });
  if (!p || p.patientId !== user.patientId || p.provider !== "fake") throw new ApiError(404, "Not found");
  const { raw, signature } = signFakeCallback({ eventId: randomUUID(), paymentId: p.id, status: outcome, amountPiasters: p.amountPiasters });
  const r = parseFake(raw, signature)!;
  return ok(await applyGatewayResult(r));
});
