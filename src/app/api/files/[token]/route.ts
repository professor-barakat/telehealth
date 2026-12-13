import { handle, ApiError } from "@/server/http";
import { objectStore, verifyLocalLink } from "@/server/storage";

// T-007: serves a file from the local store to whoever holds a signed link made by
// /api/documents/[id]/link. The link names one file and stops working after 5 minutes.
// With the S3 driver, signed links point at the bucket instead, so this route is not used.
export const GET = handle(async (req: Request, { params }: { params: Promise<{ token: string }> }) => {
  const store = objectStore();
  if (store.driver !== "local") throw new ApiError(404, "Not found");
  const { token } = await params;
  const q = new URL(req.url).searchParams;
  const { key, fileName, contentType } = verifyLocalLink(token, q.get("exp"), q.get("sig"));
  const buf = await store.get(key).catch(() => { throw new ApiError(404, "Not found"); });
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": `inline; filename="${encodeURIComponent(fileName)}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
});
