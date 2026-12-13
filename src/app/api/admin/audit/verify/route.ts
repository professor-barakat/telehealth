import { handle, ok } from "@/server/http";
import { requireUser } from "@/server/auth";
import { audit, verifyAuditChain } from "@/server/audit";

// T-047: re-computes the audit hash chain and reports the first broken entry, if any.
export const GET = handle(async () => {
  const user = await requireUser("admin");
  const report = await verifyAuditChain();
  await audit(user.id, "audit_verify", "AuditLog", null, report.ok ? `chain ok (${report.checked})` : `chain broken at #${report.firstBadSeq}`);
  return ok(report);
});
