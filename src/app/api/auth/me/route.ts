import { handle, ok, ApiError } from "@/server/http";
import { getCurrentUser } from "@/server/auth";
import { db } from "@/server/db";

export const GET = handle(async () => {
  const user = await getCurrentUser();
  if (!user) throw new ApiError(401, "Not signed in");
  const unread = await db.notification.count({ where: { userId: user.id, read: false } });
  return ok({ ...user, unreadNotifications: unread });
});
