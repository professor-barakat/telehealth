import { db } from "@/server/db";
import { handle, ok } from "@/server/http";
import { requireUser } from "@/server/auth";

export const GET = handle(async (req: Request) => {
  await requireUser();
  const specialty = new URL(req.url).searchParams.get("specialty");
  const doctors = await db.doctorProfile.findMany({
    where: { user: { status: "active" }, ...(specialty ? { specialty } : {}) },
    include: { user: { select: { name: true } }, availability: true },
    orderBy: { rating: "desc" },
  });
  return ok(
    doctors.map((d) => ({
      id: d.id, name: d.user.name, specialty: d.specialty, bio: d.bio, rating: d.rating,
      yearsOfExperience: d.yearsOfExperience, consultationFee: d.consultationFee,
      workingDays: [...new Set(d.availability.map((a) => a.dayOfWeek))].sort(),
    }))
  );
});
