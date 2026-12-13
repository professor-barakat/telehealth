import { db } from "@/server/db";
import { handle, ok } from "@/server/http";
import { requireUser } from "@/server/auth";
import { activeProvider, AI_MODEL, aiCircuit } from "@/server/ai/provider";
import { listPromptVersions } from "@/server/ai/prompts";

// AI oversight: every AI output with provider/model/confidence/review status. Content is NOT
// returned to admins (clinical data); they see metadata only.
export const GET = handle(async (req: Request) => {
  await requireUser("admin");
  const status = new URL(req.url).searchParams.get("status") || undefined;
  const outputs = await db.aIOutput.findMany({
    where: status ? { status } : {},
    orderBy: { createdAt: "desc" },
    take: 200,
    select: { id: true, serviceType: true, status: true, provider: true, model: true, confidence: true, reviewStatus: true, error: true, latencyMs: true, createdAt: true, appointmentId: true, promptVersion: true, fallbackUsed: true, redactions: true, guardrailFlags: true },
  });
  return ok({
    provider: activeProvider(),
    model: activeProvider() === "anthropic" ? AI_MODEL : "rule-based-mock-v1",
    circuit: aiCircuit.snapshot(),
    prompts: listPromptVersions(),
    outputs,
  });
});
