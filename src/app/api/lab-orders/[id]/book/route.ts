import { handle, ok } from "@/server/http";
import { requirePatient } from "@/server/auth";
import { bookLabOrder, getLabOrder } from "@/server/labs";
import { Body } from "./schema";

export const POST = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const user = await requirePatient();
  const { id } = await params;
  await bookLabOrder(user, id, Body.parse(await req.json()));
  return ok(await getLabOrder(user, id));
});
