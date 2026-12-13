// T-104: reception books for a patient found with the identifier lookup.
import { handle, ok, clientIp } from "@/server/http";
import { requireUser } from "@/server/auth";
import { bookForPatient, clinicStaff } from "@/server/clinic";

export const POST = handle(async (req: Request) => {
  const staff = await clinicStaff(await requireUser("receptionist"));
  return ok(await bookForPatient(staff, await req.json(), clientIp(req)), { status: 201 });
});
