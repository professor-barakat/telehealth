import { z } from "zod";
import { handle, ok } from "@/server/http";
import { requirePatient } from "@/server/auth";
import { bookLabOrder, getLabOrder } from "@/server/labs";

const Body = z.object({
  labId: z.string(),
  mode: z.enum(["in_lab", "home"]),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  time: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  address: z.string().max(300).optional(),
  area: z.string().max(80).optional(),
  addressNotes: z.string().max(300).optional(),
  contactPhone: z.string().max(20).optional(),
  addressConsent: z.boolean().optional(),
});

export const POST = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const user = await requirePatient();
  const { id } = await params;
  await bookLabOrder(user, id, Body.parse(await req.json()));
  return ok(await getLabOrder(user, id));
});
