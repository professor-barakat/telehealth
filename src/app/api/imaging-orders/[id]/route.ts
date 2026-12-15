import { handle, ok } from "@/server/http";
import { requireUser } from "@/server/auth";
import { cancelImagingOrder, linkImagingStudy } from "@/server/imaging";
import { Body } from "./schema";

export const PATCH = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const user = await requireUser("doctor");
  const { id } = await params;
  const b = Body.parse(await req.json());
  return ok(b.action === "cancel" ? await cancelImagingOrder(user, id, b.reason) : await linkImagingStudy(user, id, b.studyId));
});
