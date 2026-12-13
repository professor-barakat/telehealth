"use client";
// Small fetch helpers for the import wizard.

export async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error ?? `HTTP ${res.status}`);
  return data as T;
}

export const postJson = <T,>(url: string, body: unknown) =>
  api<T>(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

/** Downloads a bundled demo file and returns it as a File, as if the admin had picked it. */
export async function sampleFile(name: string): Promise<File> {
  const res = await fetch(`/api/import/samples/${name}`);
  if (!res.ok) throw new Error("sample not available");
  const blob = await res.blob();
  return new File([blob], name, { type: blob.type });
}

export interface HospitalDto {
  id: string;
  name: string;
  nameAr: string | null;
  type: "hospital" | "radiology_center" | "lab";
  city: string | null;
  status: string;
  _count: { patients: number; batches: number; identifiers: number };
}

export const TENANT_TYPES = {
  hospital: { en: "Hospital", ar: "مستشفى" },
  radiology_center: { en: "Radiology center", ar: "مركز أشعة" },
  lab: { en: "Laboratory", ar: "معمل" },
} as const;
