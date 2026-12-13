import "server-only";
import { mkdir, writeFile, readFile } from "node:fs/promises";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { ApiError } from "./http";

// Uploaded files live OUTSIDE /public and are only served through an authorised route.
export const UPLOAD_DIR = path.resolve(/*turbopackIgnore: true*/ process.env.UPLOAD_DIR || "./uploads");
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
  const rel = path.join(/*turbopackIgnore: true*/ new Date().toISOString().slice(0, 7), `${randomUUID()}.${spec.ext}`);
  const abs = path.join(/*turbopackIgnore: true*/ UPLOAD_DIR, rel);
  await mkdir(path.dirname(abs), { recursive: true });
  await writeFile(abs, buf);
  return { storagePath: rel, sha256, sizeBytes: buf.length, mimeType: file.type };
}

export async function readUpload(storagePath: string): Promise<Buffer> {
  const abs = path.resolve(/*turbopackIgnore: true*/ UPLOAD_DIR, storagePath);
  if (!abs.startsWith(UPLOAD_DIR + path.sep)) throw new ApiError(400, "Bad path");
  return readFile(abs);
}
