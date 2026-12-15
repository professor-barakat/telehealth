// T-041: admin creates a lab's first manager account.
import { handle, ok } from "@/server/http";
import { requireUser } from "@/server/auth";
import { addLabStaff } from "@/server/tenants";
import { StaffBody } from "@/lib/schemas/tenants";

export const POST = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const admin = await requireUser("admin");
  const { id } = await params;
  return ok(await addLabStaff(id, StaffBody.parse(await req.json()), admin.id), { status: 201 });
});
