import { db } from "@/server/db";
import { handle, ok } from "@/server/http";
import { requireUser } from "@/server/auth";
import { activeProvider, AI_MODEL, aiCircuit } from "@/server/ai/provider";
import { listPromptVersions } from "@/server/ai/prompts";
import { aiHealth, tokenUse } from "@/server/ai/monitor";

// AI oversight: every AI output with provider/model/confidence/review status. Content is NOT
// returned to admins (clinical data); they see metadata only.
export const GET = handle(async (req: Request) => {
  await requireUser("admin");
  const q = new URL(req.url).searchParams;
  const status = q.get("status") || undefined;
  const service = q.get("service") || undefined;
  const days = Math.min(Math.max(Number(q.get("days")) || 30, 1), 365);
  const outputs = await db.aIOutput.findMany({
    where: {
      ...(status ? { status } : {}),
      ...(service ? { serviceType: service } : {}),
      ...(q.get("fallback") === "1" ? { fallbackUsed: true } : {}),
      ...(q.get("review") ? { reviewStatus: q.get("review")! } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 200,
    select: { id: true, serviceType: true, status: true, provider: true, model: true, confidence: true, reviewStatus: true, error: true, latencyMs: true, createdAt: true, appointmentId: true, promptVersion: true, fallbackUsed: true, redactions: true, guardrailFlags: true },
  });
  return ok({
    provider: activeProvider(),
    model: activeProvider() === "anthropic" ? AI_MODEL : "rule-based-mock-v1",
    circuit: aiCircuit.snapshot(),
    prompts: listPromptVersions(),
    days,
    health: await aiHealth(days), // T-036: per-service health over the window
    tokens: tokenUse(),
    outputs,
  });
});
