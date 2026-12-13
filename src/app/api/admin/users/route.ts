import { z } from "zod";
import { db } from "@/server/db";
import { handle, ok, ApiError, clientIp } from "@/server/http";
import { requireUser } from "@/server/auth";
import { hashPassword } from "@/server/password";
import { audit } from "@/server/audit";
import { setAssignments } from "@/server/clinic";

export const GET = handle(async () => {
  await requireUser("admin");
  const users = await db.user.findMany({ orderBy: { createdAt: "desc" }, include: { doctor: { select: { specialty: true } }, staffAssignments: { select: { doctorId: true } } } });
  return ok(users.map(({ passwordHash: _p, ...u }) => u));
});

const Body = z.object({
  name: z.string().min(3), email: z.string().email(), password: z.string().min(8),
  role: z.enum(["doctor", "admin", "nurse", "receptionist"]),
  doctorIds: z.array(z.string()).max(50).optional(), // T-104: who a nurse or receptionist works for
  specialty: z.string().optional(), licenseNumber: z.string().optional(),
});

// Admin creates staff accounts (patients self-register).
export const POST = handle(async (req: Request) => {
  const admin = await requireUser("admin");
  const b = Body.parse(await req.json());
  if (await db.user.findUnique({ where: { email: b.email.toLowerCase() } })) throw new ApiError(409, "Email already exists");
  if (b.role === "doctor" && (!b.specialty || !b.licenseNumber)) throw new ApiError(400, "Specialty and license are required for doctors");
  const dept = b.specialty ? await db.department.findUnique({ where: { name: b.specialty } }) : null;
  const u = await db.user.create({
    data: {
      name: b.name, email: b.email.toLowerCase(), role: b.role, passwordHash: hashPassword(b.password),
      ...(b.role === "doctor" ? { doctor: { create: { specialty: b.specialty!, licenseNumber: b.licenseNumber!, departmentId: dept?.id } } } : {}),
    },
  });
  if (b.role === "nurse" || b.role === "receptionist") await setAssignments(u.id, b.doctorIds ?? []);
  await audit(admin.id, "CREATE", "users", u.id, `${b.role} ${b.email}`, clientIp(req));
  return ok({ id: u.id }, { status: 201 });
});
