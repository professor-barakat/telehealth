import { z } from "zod";
import { db } from "@/server/db";
import { handle, ok, ApiError, clientIp } from "@/server/http";
import { hashPassword } from "@/server/password";
import { audit } from "@/server/audit";
import { recordConsents } from "@/server/consent";

// Patient self-registration. Doctors and admins are created by an admin.
const Body = z.object({
  name: z.string().min(3),
  email: z.string().email(),
  password: z.string().min(8),
  phone: z.string().optional(),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  gender: z.enum(["male", "female"]),
  allergies: z.array(z.string()).default([]),
  consentTelehealth: z.literal(true),
  consentAiProcessing: z.boolean(),
});

export const POST = handle(async (req: Request) => {
  const b = Body.parse(await req.json());
  const exists = await db.user.findUnique({ where: { email: b.email.toLowerCase() } });
  if (exists) throw new ApiError(409, "Email already registered");
  const user = await db.user.create({
    data: {
      email: b.email.toLowerCase(), name: b.name, phone: b.phone, role: "patient",
      passwordHash: hashPassword(b.password),
      patient: {
        create: {
          dateOfBirth: new Date(b.dateOfBirth), gender: b.gender,
          allergies: b.allergies, chronicConditions: [], currentMedications: [],
          consentTelehealth: true, consentAiProcessing: b.consentAiProcessing,
        },
      },
    },
    include: { patient: { select: { id: true } } },
  });
  await recordConsents(user.patient!.id, { telehealth: true, ai_processing: b.consentAiProcessing }, { source: "registration", byUserId: user.id, ip: clientIp(req) });
  await audit(user.id, "REGISTER", "users", user.id, "Patient self-registration", clientIp(req));
  return ok({ id: user.id }, { status: 201 });
});
