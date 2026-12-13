// T-055: public page a pharmacist or lab opens from the printed prescription.
import { Suspense } from "react";
import { connection } from "next/server";
import { verifyPrescription } from "@/server/erx";

async function VerifyRx({ params, searchParams }: { params: Promise<{ number: string }>; searchParams: Promise<{ c?: string }> }) {
  await connection(); // always checked live, never cached
  const { number } = await params;
  const { c } = await searchParams;
  const r = await verifyPrescription(decodeURIComponent(number), c ?? "");
  const ok = r.valid && r.status === "active";
  return (
    <main className="min-h-screen bg-slate-50 flex items-center justify-center p-6" dir="rtl">
      <div className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
        <h1 className="text-xl font-bold text-slate-900">التحقق من روشتة إلكترونية</h1>
        {!r.valid ? (
          <p className="rounded-lg bg-rose-50 border border-rose-200 p-4 text-rose-900">
            {"tampered" in r && r.tampered ? "الروشتة دي اتعدّل فيها بعد ما الدكتور وقّعها. متتصرفش بيها." : "مش لاقيين روشتة بالرقم والكود دول. اتأكد من الرقم المكتوب على الورقة."}
          </p>
        ) : (
          <>
            <p className={`rounded-lg p-4 border ${ok ? "bg-emerald-50 border-emerald-200 text-emerald-900" : "bg-amber-50 border-amber-200 text-amber-900"}`}>
              {ok ? "الروشتة سليمة وموقّعة من الدكتور." : "الروشتة دي اتلغت من الدكتور."}
            </p>
            <dl className="grid grid-cols-2 gap-2 text-sm">
              <dt className="text-slate-500">رقم الروشتة</dt><dd dir="ltr" className="text-start">{r.number}</dd>
              <dt className="text-slate-500">التاريخ</dt><dd>{new Date(r.issuedAt).toLocaleString("ar-EG", { timeZone: "Africa/Cairo" })}</dd>
              <dt className="text-slate-500">الدكتور</dt><dd>{r.doctor.name} · {r.doctor.specialty} · ترخيص {r.doctor.licenseNumber}</dd>
              <dt className="text-slate-500">المريض</dt><dd dir="ltr" className="text-start">{r.patientInitials}</dd>
            </dl>
            <ul className="divide-y divide-slate-100 text-sm" dir="ltr">
              {r.items.map((i, k) => <li key={k} className="py-2"><b>{i.medication}</b> {i.dosage} · {i.frequency} · {i.durationDays} days</li>)}
            </ul>
          </>
        )}
      </div>
    </main>
  );
}

export default function VerifyRxPage(props: { params: Promise<{ number: string }>; searchParams: Promise<{ c?: string }> }) {
  return <Suspense><VerifyRx {...props} /></Suspense>;
}
