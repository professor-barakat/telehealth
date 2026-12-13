import { handle, ok, ApiError } from "@/server/http";
import { getCurrentUser } from "@/server/auth";
import { db } from "@/server/db";

export const GET = handle(async () => {
  const user = await getCurrentUser();
  if (!user) throw new ApiError(401, "Not signed in");
  const [unread, extra] = await Promise.all([
    db.notification.count({ where: { userId: user.id, read: false } }),
    db.user.findUnique({ where: { id: user.id }, select: { totpEnabled: true } }),
  ]);
  return ok({ ...user, totpEnabled: !!extra?.totpEnabled, unreadNotifications: unread });
});
