import { z } from "zod";
import { db } from "@/server/db";
import { handle, ok, ApiError } from "@/server/http";
import { requirePatient } from "@/server/auth";
import { patientChat } from "@/server/ai/services";
import { audit } from "@/server/audit";
import type { Prisma } from "@/generated/prisma/client";

export const GET = handle(async () => {
  const user = await requirePatient();
  return ok(await db.chatMessage.findMany({ where: { patientId: user.patientId }, orderBy: { createdAt: "asc" }, take: 100 }));
});

const Body = z.object({ message: z.string().min(1).max(1500) });

export const POST = handle(async (req: Request) => {
  const user = await requirePatient();
  const { message } = Body.parse(await req.json());
  const p = await db.patientProfile.findUniqueOrThrow({ where: { id: user.patientId } });
  if (!p.consentAiProcessing) throw new ApiError(403, "AI processing consent is off in your settings");
  const history = await db.chatMessage.findMany({ where: { patientId: p.id }, orderBy: { createdAt: "asc" }, take: 20 });
  await db.chatMessage.create({ data: { patientId: p.id, role: "user", content: message, sources: [] } });
  const { data, sources } = await patientChat(p.id, message, history);
  const reply = await db.chatMessage.create({
    data: {
      patientId: p.id, role: "assistant", content: data.answerAr, escalate: data.escalate,
      sources: sources as unknown as Prisma.InputJsonValue,
    },
  });
  if (data.escalate) await audit(user.id, "CHAT_ESCALATION", "chat", reply.id, message.slice(0, 200));
  return ok(reply);
});
