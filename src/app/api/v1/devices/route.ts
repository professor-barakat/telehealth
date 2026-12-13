// T-086: register this phone for push notifications, list them, or remove one at sign-out.
import { z } from "zod";
import { handle, ok, clientIp } from "@/server/http";
import { requireUser } from "@/server/auth";
import { listDevices, registerDevice, removeDevice } from "@/server/devices";

export const GET = handle(async () => {
  const user = await requireUser();
  return ok(await listDevices(user.id));
});

export const POST = handle(async (req: Request) => {
  const user = await requireUser();
  return ok(await registerDevice(user.id, await req.json(), clientIp(req)), { status: 201 });
});

export const DELETE = handle(async (req: Request) => {
  const user = await requireUser();
  const { token } = z.object({ token: z.string().min(1) }).parse(await req.json());
  return ok(await removeDevice(user.id, token, clientIp(req)));
});
