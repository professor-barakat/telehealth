import { handle, ok } from "@/server/http";
import { requireUser } from "@/server/auth";
import { enterResults, getLabOrder } from "@/server/labs";
import { Body } from "./schema";

export const POST = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const user = await requireUser("lab");
  const { id } = await params;
  await enterResults(user, id, Body.parse(await req.json()).results);
  return ok(await getLabOrder(user, id));
});
