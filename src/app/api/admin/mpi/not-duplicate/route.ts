// T-090: someone checked a pair and they are two different people.
import { z } from "zod";
import { handle, ok } from "@/server/http";
import { requireUser } from "@/server/auth";
import { markNotDuplicate } from "@/server/mpi";

const Body = z.object({ aId: z.string().min(1), bId: z.string().min(1) });

export const POST = handle(async (req: Request) => {
  const admin = await requireUser("admin");
  const b = Body.parse(await req.json());
  await markNotDuplicate(b.aId, b.bId, admin.id);
  return ok({ done: true });
});
