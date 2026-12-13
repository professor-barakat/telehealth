import { cookies } from "next/headers";
import { handle, ok } from "@/server/http";
import { SESSION_COOKIE } from "@/lib/session-token";

export const POST = handle(async () => {
  (await cookies()).delete(SESSION_COOKIE);
  return ok({ ok: true });
});
