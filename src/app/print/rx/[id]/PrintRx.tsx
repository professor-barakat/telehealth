"use client";

// T-055: printable e-prescription. "Print" in the browser saves it as a PDF.
import React from "react";
import { useApi } from "@/lib/api";
import { ErrorBox, Loading } from "@/components/ui";

interface Rx {
  id: string; number: string | null; status: string; issuedAt: string; notes: string | null; verifyUrl: string | null; verifyQrSvg?: string | null;
  doctor: { name: string; specialty: string; licenseNumber: string };
  patient: { name: string; dateOfBirth: string };
  items: { id: string; medication: string; dosage: string; frequency: string; durationDays: number; instructions: string | null }[];
}

export function PrintRx({ id }: { id: string }) {
  const { data, loading, error } = useApi<Rx>(`/api/prescriptions/${id}`);
  if (loading) return <Loading />;
  if (error || !data) return <ErrorBox error={error ?? "Not found"} />;
  const code = data.verifyUrl ? new URL(data.verifyUrl).searchParams.get("c") : null;
  return (
    <main className="max-w-2xl mx-auto p-8 bg-white text-slate-900 print:p-0">
      <div className="flex justify-between items-start border-b border-slate-300 pb-4">
        <div>
          <h1 className="text-xl font-bold">{data.doctor.name}</h1>
          <p className="text-sm">{data.doctor.specialty} · Licence {data.doctor.licenseNumber}</p>
        </div>
        <div className="text-end text-sm">
          <p className="font-mono font-semibold">{data.number ?? "Not signed"}</p>
          <p>{new Date(data.issuedAt).toLocaleString("en-GB", { timeZone: "Africa/Cairo" })}</p>
        </div>
      </div>
      {data.status === "cancelled" && <p className="mt-4 p-3 border-2 border-rose-600 text-rose-700 font-bold text-center">CANCELLED · ملغية</p>}
      <p className="mt-4 text-sm">Patient: <b>{data.patient.name}</b> · born {new Date(data.patient.dateOfBirth).toLocaleDateString("en-GB")}</p>
      <ol className="mt-4 space-y-3 list-decimal ms-5">
        {data.items.map((i) => (
          <li key={i.id}><b>{i.medication}</b> {i.dosage}<br /><span className="text-sm">{i.frequency} · {i.durationDays} days{i.instructions ? ` · ${i.instructions}` : ""}</span></li>
        ))}
      </ol>
      {data.notes && <p className="mt-4 text-sm">Notes: {data.notes}</p>}
      {data.verifyUrl && (
        <div className="mt-8 border-t border-slate-300 pt-4 text-xs flex items-start gap-4">
          {data.verifyQrSvg && (
            // eslint-disable-next-line @next/next/no-img-element -- an inline SVG made on the server, not a file to optimise
            <img src={`data:image/svg+xml;utf8,${encodeURIComponent(data.verifyQrSvg)}`} alt="QR code to check this prescription" width={112} height={112} className="shrink-0" />
          )}
          <div className="space-y-1">
            <p>Signed electronically. Scan the code or open:</p>
            <p className="font-mono break-all">{data.verifyUrl}</p>
            <p>Verification code: <span className="font-mono font-semibold">{code}</span></p>
          </div>
        </div>
      )}
      <button onClick={() => window.print()} className="mt-6 px-4 py-2 rounded-lg bg-brand-600 text-white text-sm print:hidden">Print / Save as PDF</button>
    </main>
  );
}
