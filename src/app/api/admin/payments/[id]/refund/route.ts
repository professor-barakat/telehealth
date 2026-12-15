// T-070: admin sends money back, all or part.
import { handle, ok } from "@/server/http";
import { requireUser } from "@/server/auth";
import { requestRefund } from "@/server/payments";
import { toPiasters } from "@/lib/payments/signatures";
import { Body } from "./schema";

export const POST = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const admin = await requireUser("admin");
  const { id } = await params;
  const b = Body.parse(await req.json());
  return ok(await requestRefund(id, toPiasters(b.amountEgp), admin.id, b.reason));
});
