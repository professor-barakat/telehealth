import { z } from "zod";
import { db } from "@/server/db";
import { requireUser } from "@/server/auth";
import { handle, ok } from "@/server/http";
import { audit } from "@/server/audit";

export const GET = handle(async () => {
  await requireUser("admin");
  const hospitals = await db.hospital.findMany({
    orderBy: { createdAt: "asc" },
    include: { _count: { select: { patients: true, batches: true, identifiers: true } } },
  });
  return ok({ hospitals });
});

const Body = z.object({
  name: z.string().trim().min(2),
  nameAr: z.string().trim().optional(),
  type: z.enum(["hospital", "radiology_center", "lab"]),
  city: z.string().trim().optional(),
});

export const POST = handle(async (req: Request) => {
  const user = await requireUser("admin");
  const data = Body.parse(await req.json());
  const hospital = await db.hospital.create({ data });
  await audit(user.id, "hospital.create", "Hospital", hospital.id, `${data.type}: ${data.name}`);
  return ok({ hospital }, { status: 201 });
});
