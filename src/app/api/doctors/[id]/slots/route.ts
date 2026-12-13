import { handle, ok, ApiError } from "@/server/http";
import { requireUser } from "@/server/auth";
import { getSlots } from "@/server/scheduling";

export const GET = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  await requireUser();
  const { id } = await params;
  const date = new URL(req.url).searchParams.get("date");
  if (!date) throw new ApiError(400, "date is required");
  return ok(await getSlots(id, date));
});
