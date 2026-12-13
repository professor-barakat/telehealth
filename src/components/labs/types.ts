import type { LabMode, LabStatus } from "@/lib/labs";

export interface LabOrderItemView {
  id: string; requestedCode: string; name: string; nameAr: string | null; priceEgp: number;
  sampleType: string | null; fastingHours: number | null;
  value: number | null; valueText: string | null; unit: string | null; refLow: number | null; refHigh: number | null; flag: string | null;
}
export interface LabOrderView {
  id: string; number: string; status: LabStatus; statusLabel: { en: string; ar: string }; mode: LabMode | null;
  clinicalNotes: string | null; patientName: string; doctorName: string | null;
  lab: { id: string; name: string; nameAr: string | null; address: string | null; phone: string | null } | null;
  visitStart: string | null; visitEnd: string | null; collectorName: string | null;
  area: string | null; address: string | null; addressNotes: string | null; contactPhone: string | null;
  homeVisitFeeEgp: number; testsTotalEgp: number; totalEgp: number;
  bookedAt: string | null; collectedAt: string | null; resultedAt: string | null; cancelledAt: string | null; cancelReason: string | null; createdAt: string;
  items: LabOrderItemView[];
  events: { status: string; note: string | null; at: string }[];
  patientPhone?: string | null; patientSex?: string; patientDob?: string;
}
export interface LabView {
  id: string; name: string; nameAr: string | null; city: string | null; address: string | null; phone: string | null;
  homeVisits: boolean; homeVisitFeeEgp: number; areas: string[];
  tests: { id: string; code: string; loinc: string | null; name: string; nameAr: string; sampleType: string; fastingHours: number | null; priceEgp: number; turnaroundHours: number; homeCollection: boolean }[];
}
