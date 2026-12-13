// T-115: rename, set the city, or move an organization between onboarding, active and inactive.
import { z } from "zod";
import { handle, ok } from "@/server/http";
import { requireUser } from "@/server/auth";
import { onboardingChecklist, setTenantStatus, TenantPatch, updateTenant } from "@/server/tenants";

export const GET = handle(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  await requireUser("admin");
  const { id } = await params;
  return ok(await onboardingChecklist(id));
});

const Body = TenantPatch.extend({ status: z.enum(["onboarding", "active", "inactive"]).optional() });

export const PATCH = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const admin = await requireUser("admin");
  const { id } = await params;
  const { status, ...patch } = Body.parse(await req.json());
  if (Object.keys(patch).length) await updateTenant(id, patch, admin.id);
  if (status) await setTenantStatus(id, status, admin.id);
  return ok(await onboardingChecklist(id));
});
