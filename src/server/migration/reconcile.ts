import "server-only";
// T-105: reconciliation report for one import batch.
// It answers: did every row of the source file end up somewhere we can name, and do the stored values match the file?
import { db } from "@/server/db";
import { ApiError } from "@/server/http";
import type { ImagingRecord, ObservationRecord, PreviewRow } from "@/lib/migration/types";

export interface KindLine {
  kind: string;
  sourceRows: number;
  written: number;
  quarantined: number;
  skippedDuplicates: number;
  unaccounted: number; // rows with no outcome at all: should always be 0
}

export interface Discrepancy { kind: "observation" | "imaging"; problem: "missing_in_db" | "extra_in_db" | "left_after_rollback"; key: string; rowIndex?: number }

const obsKey = (takenAt: string | Date, value: number) => `${new Date(takenAt).toISOString()}|${Number(value)}`;

/** Multiset difference: what `a` has that `b` doesn't, counting repeats. */
function minus<T extends { key: string }>(a: T[], b: { key: string }[]): T[] {
  const left = new Map<string, number>();
  for (const x of b) left.set(x.key, (left.get(x.key) ?? 0) + 1);
  const out: T[] = [];
  for (const x of a) {
    const n = left.get(x.key) ?? 0;
    if (n > 0) left.set(x.key, n - 1);
    else out.push(x);
  }
  return out;
}

export async function reconcileBatch(batchId: string) {
  const batch = await db.importBatch.findUnique({ where: { id: batchId }, include: { hospital: { select: { name: true } } } });
  if (!batch) throw new ApiError(404, "Batch not found");
  if (batch.status === "preview") throw new ApiError(409, "This batch was never imported, so there is nothing to reconcile");
  const rows = batch.preview as unknown as PreviewRow[];
  const q = await db.quarantineItem.findMany({ where: { batchId }, select: { rowIndex: true, kind: true, status: true } });
  const quarantinedRows = new Set(q.map((x) => x.rowIndex));

  const [obs, studies, createdPatients, identifiers] = await Promise.all([
    db.observation.findMany({ where: { importBatchId: batchId }, select: { takenAt: true, value: true } }),
    db.imagingStudy.findMany({ where: { importBatchId: batchId }, select: { studyInstanceUid: true } }),
    db.patientProfile.count({ where: { importBatchId: batchId } }),
    db.patientIdentifier.count({ where: { importBatchId: batchId } }),
  ]);
  const rolledBack = batch.status === "rolled_back";

  const line = (kind: string, written: number): KindLine => {
    const src = rows.filter((r) => r.kind === kind);
    const quarantined = src.filter((r) => quarantinedRows.has(r.index)).length;
    const skippedDuplicates = src.filter((r) => r.status === "duplicate" && !quarantinedRows.has(r.index)).length;
    // patient duplicates inside the file are folded into their first row, so they count as written
    const dupWritten = kind === "patient" ? skippedDuplicates : 0;
    return {
      kind, sourceRows: src.length, written: written + dupWritten, quarantined, skippedDuplicates: skippedDuplicates - dupWritten,
      unaccounted: rolledBack ? 0 : Math.max(0, src.length - (written + dupWritten) - quarantined - (skippedDuplicates - dupWritten)),
    };
  };

  // what the file says should be in the database now
  const expectedObs = rows
    .filter((r) => r.kind === "observation" && r.status !== "duplicate" && r.status !== "rejected" && !quarantinedRows.has(r.index) && r.record)
    .map((r) => { const rec = r.record as ObservationRecord; return { key: obsKey(rec.takenAt, rec.value), rowIndex: r.index }; });
  const expectedStudies = rows
    .filter((r) => r.kind === "imaging" && r.status !== "duplicate" && r.status !== "rejected" && !quarantinedRows.has(r.index) && r.record)
    .map((r) => ({ key: (r.record as ImagingRecord).studyInstanceUid ?? "", rowIndex: r.index }));
  const dbObs = obs.map((o) => ({ key: obsKey(o.takenAt, o.value) }));
  const dbStudies = studies.map((s) => ({ key: s.studyInstanceUid ?? "" }));

  const discrepancies: Discrepancy[] = [];
  if (rolledBack) {
    for (const o of dbObs) discrepancies.push({ kind: "observation", problem: "left_after_rollback", key: o.key });
    for (const s of dbStudies) discrepancies.push({ kind: "imaging", problem: "left_after_rollback", key: s.key });
  } else {
    for (const m of minus(expectedObs, dbObs)) discrepancies.push({ kind: "observation", problem: "missing_in_db", key: m.key, rowIndex: m.rowIndex });
    for (const x of minus(dbObs, expectedObs)) discrepancies.push({ kind: "observation", problem: "extra_in_db", key: x.key });
    for (const m of minus(expectedStudies, dbStudies)) discrepancies.push({ kind: "imaging", problem: "missing_in_db", key: m.key, rowIndex: m.rowIndex });
    for (const x of minus(dbStudies, expectedStudies)) discrepancies.push({ kind: "imaging", problem: "extra_in_db", key: x.key });
  }

  const counts = (batch.counts ?? {}) as Record<string, number>;
  const kinds = [...new Set(rows.map((r) => r.kind))];
  const lines = kinds.map((k) =>
    k === "observation" ? line(k, rolledBack ? 0 : obs.length)
      : k === "imaging" ? line(k, rolledBack ? 0 : studies.length)
        : k === "patient" ? line(k, rolledBack ? 0 : (counts.createdPatients ?? 0) + (counts.linkedPatients ?? 0))
          : line(k, 0));

  return {
    batchId, fileName: batch.fileName, hospital: batch.hospital.name, status: batch.status,
    committedAt: batch.committedAt, rolledBackAt: batch.rolledBackAt,
    lines,
    stillLinked: { createdPatients, identifiers }, // after a rollback, patients kept because they already used the platform
    quarantine: {
      pending: q.filter((x) => x.status === "pending").length,
      resolved: q.filter((x) => x.status === "resolved").length,
      discarded: q.filter((x) => x.status === "discarded").length,
    },
    discrepancies,
    balanced: discrepancies.length === 0 && lines.every((l) => l.unaccounted === 0),
  };
}

export function reconcileCsv(r: Awaited<ReturnType<typeof reconcileBatch>>): string {
  const out = ["section,kind,source_rows,written,quarantined,skipped_duplicates,unaccounted,problem,key,row"];
  for (const l of r.lines) out.push(["summary", l.kind, l.sourceRows, l.written, l.quarantined, l.skippedDuplicates, l.unaccounted, "", "", ""].join(","));
  for (const d of r.discrepancies) out.push(["discrepancy", d.kind, "", "", "", "", "", d.problem, `"${d.key}"`, d.rowIndex ?? ""].join(","));
  return out.join("\n") + "\n";
}
