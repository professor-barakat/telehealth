import { ApiError } from "@/server/http";
import { requireApiKey } from "@/server/partners";
import { audit } from "@/server/audit";
import { buildAck, hl7ToRows, splitMessages } from "@/lib/migration/hl7";
import { createPreviewBatch } from "@/server/migration/pipeline";
import { log } from "@/lib/log";

// T-056: HTTP listener for HL7 v2 (ADT / ORU). The HIS or lab system posts raw messages with its
// API key; they land in an import preview batch that a hospital admin reviews and commits.
// The answer is an HL7 ACK per message (AA accepted, AE some rows rejected, AR nothing usable).
const MAX_BYTES = 5 * 1024 * 1024;

function hl7Response(text: string, status = 200) {
  return new Response(text, { status, headers: { "Content-Type": "application/hl7-v2; charset=utf-8" } });
}

export async function POST(req: Request) {
  let text = "";
  try {
    if (Number(req.headers.get("content-length") ?? 0) > MAX_BYTES) throw new ApiError(413, "message too large");
    text = await req.text(); // read first so even a refusal can echo the sender's control id
    if (text.length > MAX_BYTES) throw new ApiError(413, "message too large");
    const partner = await requireApiKey(req, "hl7:write");
    const messages = splitMessages(text);
    if (!messages.length) return hl7Response(buildAck(text, "AR", "no MSH segment"), 400);
    const rows = hl7ToRows(text);
    const usable = rows.filter((r) => r.record && !r.errors.length).length;
    if (!usable) return hl7Response(messages.map((m) => buildAck(m, "AR", rows[0]?.errors[0] ?? "nothing to import")).join("\r\n"), 400);
    if (!partner.createdById) throw new ApiError(400, "API key has no owner to attribute the import to");
    const { batch, counts } = await createPreviewBatch({ hospitalId: partner.hospitalId, sourceType: "hl7", fileName: `hl7-${new Date().toISOString()}.hl7`, rows, userId: partner.createdById });
    await audit(null, "hl7.receive", "ImportBatch", batch.id, `key ${partner.keyId}: ${messages.length} message(s), ${counts.total} rows`);
    const code = counts.rejected ? "AE" : "AA";
    return hl7Response(messages.map((m) => buildAck(m, code, code === "AE" ? `${counts.rejected} row(s) rejected, see batch ${batch.id}` : `batch ${batch.id}`)).join("\r\n"));
  } catch (e) {
    const status = e instanceof ApiError ? e.status : 500;
    const note = e instanceof ApiError ? e.message : "internal error";
    if (status === 500) log.error("hl7 listener failed", { err: e });
    return hl7Response(buildAck(text || "MSH|^~\\&|", status >= 500 ? "AE" : "AR", note), status);
  }
}
