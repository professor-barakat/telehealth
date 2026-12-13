import { z } from "zod";
import { handle, ok } from "@/server/http";
import { requireDoctor, assertCanAccessPatient } from "@/server/auth";
import { recordQA } from "@/server/ai/services";
import { audit } from "@/server/audit";

const Body = z.object({ question: z.string().min(3).max(500) });

export const POST = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const user = await requireDoctor();
  const { id } = await params;
  await assertCanAccessPatient(user, id);
  const { question } = Body.parse(await req.json());
  const { data, output } = await recordQA(id, question);
  await audit(user.id, "AI_RECORD_QA", "patients", id, question.slice(0, 200));
  return ok({ ...data, sources: output.sources, provider: output.provider, model: output.model });
});
