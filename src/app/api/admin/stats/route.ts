import { db } from "@/server/db";
import { handle, ok } from "@/server/http";
import { requireUser } from "@/server/auth";
import { clinicLocalToUtc, clinicToday } from "@/lib/time";

export const GET = handle(async () => {
  await requireUser("admin");
  const from = clinicLocalToUtc(clinicToday(), "00:00");
  const to = new Date(from.getTime() + 86400_000);
  const [patients, doctors, aptsToday, completedToday, aiTotal, aiFailed, aiByService, aiReview, recentAudit, overrides, escalations] = await Promise.all([
    db.user.count({ where: { role: "patient" } }),
    db.user.count({ where: { role: "doctor" } }),
    db.appointment.count({ where: { scheduledAt: { gte: from, lt: to } } }),
    db.appointment.count({ where: { scheduledAt: { gte: from, lt: to }, status: "completed" } }),
    db.aIOutput.count(),
    db.aIOutput.count({ where: { status: "failed" } }),
    db.aIOutput.groupBy({ by: ["serviceType"], _count: { _all: true }, _avg: { confidence: true, latencyMs: true } }),
    db.aIOutput.groupBy({ by: ["reviewStatus"], where: { serviceType: "soap_draft" }, _count: { _all: true } }),
    db.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 8, include: { user: { select: { name: true } } } }),
    db.prescription.count({ where: { overrideReason: { not: null } } }),
    db.chatMessage.count({ where: { escalate: true } }),
  ]);
  return ok({
    patients, doctors, aptsToday, completedToday, aiTotal, aiFailed, overrides, escalations,
    aiByService: aiByService.map((g) => ({ serviceType: g.serviceType, count: g._count._all, avgConfidence: g._avg.confidence, avgLatencyMs: g._avg.latencyMs })),
    soapReview: Object.fromEntries(aiReview.map((g) => [g.reviewStatus, g._count._all])),
    recentAudit: recentAudit.map((a) => ({ ...a, userName: a.user?.name ?? "system" })),
  });
});
