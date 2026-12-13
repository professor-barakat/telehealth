import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { ApiError } from "./http";
import { objectStore } from "./storage";

export { UPLOAD_DIR } from "./storage";

// Uploaded files never live under /public: they go to the object store (T-007) and are served
// only through an authorised route or a short-lived signed link.
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

const ALLOWED: Record<string, { ext: string; magic?: number[] }> = {
  "application/pdf": { ext: "pdf", magic: [0x25, 0x50, 0x44, 0x46] }, // %PDF
  "image/png": { ext: "png", magic: [0x89, 0x50, 0x4e, 0x47] },
  "image/jpeg": { ext: "jpg", magic: [0xff, 0xd8, 0xff] },
  "image/webp": { ext: "webp" },
  "text/plain": { ext: "txt" },
};

export async function saveUpload(file: File): Promise<{ storagePath: string; sha256: string; sizeBytes: number; mimeType: string }> {
  const spec = ALLOWED[file.type];
  if (!spec) throw new ApiError(415, "Only PDF, PNG, JPEG, WEBP or TXT files are allowed");
  if (file.size > MAX_UPLOAD_BYTES) throw new ApiError(413, "File is larger than 10 MB");
  const buf = Buffer.from(await file.arrayBuffer());
  if (spec.magic && !spec.magic.every((b, i) => buf[i] === b)) {
    throw new ApiError(415, "File content does not match its type");
  }
  const sha256 = createHash("sha256").update(buf).digest("hex");
  const rel = `${new Date().toISOString().slice(0, 7)}/${randomUUID()}.${spec.ext}`;
  await objectStore().put(rel, buf, file.type);
  return { storagePath: rel, sha256, sizeBytes: buf.length, mimeType: file.type };
}

export async function readUpload(storagePath: string): Promise<Buffer> {
  return objectStore().get(storagePath);
}
