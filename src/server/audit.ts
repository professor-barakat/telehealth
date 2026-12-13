import "server-only";
import { db } from "./db";

export async function audit(
  userId: string | null,
  action: string,
  resource: string,
  resourceId?: string | null,
  details?: string,
  ipAddress?: string | null
) {
  try {
    await db.auditLog.create({ data: { userId, action, resource, resourceId, details, ipAddress } });
  } catch (e) {
    console.error("audit log failed", e); // never block the clinical action on logging
  }
}

export async function notify(userId: string, title: string, message: string, type = "system") {
  await db.notification.create({ data: { userId, title, message, type } });
}
