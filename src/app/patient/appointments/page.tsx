"use client";

import React, { useEffect, useState } from "react";
import { useLang } from "@/components/shared/AppShell";
import { Calendar, Clock, Star, CheckCircle2, Sparkles, Mic, MicOff, Siren, Stethoscope, XCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { api, useApi } from "@/lib/api";
import { formatDate, formatTime, getStatusColor, getInitials, cn } from "@/lib/utils";
import { clinicToday } from "@/lib/time";
import { AIMeta, Badge, Button, Card, Empty, ErrorBox, Field, Loading, PageHeader, inputCls } from "@/components/ui";
import { useSpeech } from "@/components/useSpeech";
import { Reschedule } from "@/components/patient/Reschedule";

interface Doctor { id: string; name: string; specialty: string; bio: string | null; rating: number | null; yearsOfExperience: number | null; consultationFee: number | null; workingDays: number[] }
interface Apt { id: string; doctorId: string; scheduledAt: string; status: string; type: string; doctorName: string; doctorSpecialty: string; fee: number | null; payment: { status: string; refundedEgp: number } | null }
const PAY_AR: Record<string, string> = { pending: "مستني الدفع", paid: "مدفوع", failed: "الدفع فشل", partially_refunded: "رجعلك جزء", refunded: "رجعلك المبلغ" };
interface Triage { id: string; specialty: string; urgency: "emergency" | "urgent" | "routine"; redFlags: string[]; adviceAr: string; followUpQuestionsAr: string[]; confidence: number; provider: string; model: string }
interface Slot { time: string; startsAt: string; available: boolean }
interface WaitEntry { id: string; doctorId: string | null; specialty: string | null; fromDate: string; toDate: string; autoBook: boolean; status: string }
const WAIT_STATUS_AR: Record<string, string> = { waiting: "منتظر", booked: "اتحجز", offered: "اتبعتلك ميعاد", cancelled: "ملغي", expired: "انتهى" };

const DAYS_AR = ["الحد", "الاتنين", "التلات", "الأربع", "الخميس", "الجمعة", "السبت"];

export default function PatientAppointmentsPage() {
  const { t } = useLang();
  const doctors = useApi<Doctor[]>("/api/doctors");
  const mine = useApi<Apt[]>("/api/appointments");
  const waits = useApi<WaitEntry[]>("/api/waitlist");
  const [autoBook, setAutoBook] = useState(true);
  const [moving, setMoving] = useState<string | null>(null);

  // ── Step 1: AI symptom triage
  const [symptoms, setSymptoms] = useState("");
  const [triage, setTriage] = useState<Triage | null>(null);
  const [triaging, setTriaging] = useState(false);
  const [triageErr, setTriageErr] = useState<string | null>(null);
  const speech = useSpeech({ lang: "ar-EG", onFinal: (t) => setSymptoms((s) => (s ? s + " " : "") + t) });

  const runTriage = async () => {
    setTriaging(true); setTriageErr(null);
    try {
      const t = await api<Triage>("/api/triage", { method: "POST", json: { text: symptoms } });
      setTriage(t);
      if (t.urgency !== "emergency") setSpecialty(t.specialty);
    } catch (e) { setTriageErr((e as Error).message); }
    finally { setTriaging(false); }
  };

  // ── Step 2: pick doctor / date / slot
  const [specialty, setSpecialty] = useState("All");
  const [doctor, setDoctor] = useState<Doctor | null>(null);
  const [date, setDate] = useState(clinicToday());
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const [type, setType] = useState<"initial" | "follow-up">("initial");
  const [booking, setBooking] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!doctor) return;
    setSlots(null); setTime(null);
    api<{ slots: Slot[] }>(`/api/doctors/${doctor.id}/slots?date=${date}`).then((r) => setSlots(r.slots)).catch(() => setSlots([]));
  }, [doctor, date]);

  const book = async () => {
    if (!doctor || !time) return;
    setBooking(true); setMsg(null);
    try {
      await api("/api/appointments", { method: "POST", json: { doctorId: doctor.id, date, time, type, reason: symptoms || undefined, triageId: triage?.id } });
      setMsg({ ok: true, text: `تم الحجز مع ${doctor.name} يوم ${date} الساعة ${time} (بتوقيت القاهرة).` });
      setDoctor(null); mine.reload();
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
      // slot may have been taken meanwhile → refresh
      api<{ slots: Slot[] }>(`/api/doctors/${doctor.id}/slots?date=${date}`).then((r) => setSlots(r.slots));
    } finally { setBooking(false); }
  };

  // T-070: start a payment and go to the checkout page
  const router = useRouter();
  const pay = async (id: string) => {
    try {
      const r = await api<{ checkoutUrl: string }>("/api/payments", { method: "POST", json: { kind: "appointment", refId: id } });
      router.push(r.checkoutUrl);
    } catch (e) { setMsg({ ok: false, text: (e as Error).message }); }
  };

  const cancel = async (id: string) => {
    await api(`/api/appointments/${id}`, { method: "PATCH", json: { status: "cancelled" } });
    mine.reload();
  };

  const specialties = ["All", ...new Set((doctors.data ?? []).map((d) => d.specialty))];
  const list = (doctors.data ?? []).filter((d) => specialty === "All" || d.specialty === specialty);

  return (
    <div className="space-y-6">
      <PageHeader title={t("My appointments", "مواعيدي")} subtitle="اوصف تعبك الأول والذكاء الاصطناعي يقترحلك التخصص المناسب ويتأكد إن حالتك مش طارئة." />

      {/* Triage */}
      <Card title="1. إيه اللي تاعبك؟" icon={<Sparkles className="w-4 h-4 text-indigo-600" />}>
        <div dir="rtl" className="space-y-3">
          <textarea aria-label="سبب الزيارة" rows={3} className={inputCls} placeholder="مثال: عندي وجع في ركبتي اليمين بقاله أسبوع وبيزيد مع السلم..." value={symptoms + (speech.interim ? " " + speech.interim : "")} onChange={(e) => setSymptoms(e.target.value)} />
          <div className="flex flex-wrap gap-2">
            <Button variant="ai" onClick={runTriage} loading={triaging} disabled={symptoms.trim().length < 5}><Sparkles className="w-4 h-4" />اقترح التخصص</Button>
            {speech.supported && (
              <Button variant="secondary" onClick={speech.listening ? speech.stop : speech.start}>
                {speech.listening ? <><MicOff className="w-4 h-4 text-rose-600" />وقف التسجيل</> : <><Mic className="w-4 h-4" />اتكلم بدل ما تكتب</>}
              </Button>
            )}
            <button className="text-xs text-muted underline" onClick={() => setTriage(null)}>أو اختار التخصص بنفسك</button>
          </div>
          <ErrorBox error={triageErr} />
          {triage && (
            <div className={cn("rounded-xl border p-4 space-y-2", triage.urgency === "emergency" ? "border-red-300 bg-red-50" : triage.urgency === "urgent" ? "border-amber-200 bg-amber-50" : "border-emerald-200 bg-emerald-50")}>
              {triage.urgency === "emergency" ? (
                <div className="flex items-start gap-3">
                  <Siren className="w-7 h-7 text-red-600 shrink-0" />
                  <div>
                    <p className="font-bold text-red-800 text-lg">حالة طارئة محتملة</p>
                    <p className="text-sm text-red-900">{triage.adviceAr}</p>
                    <a href="tel:123" className="inline-block mt-2 px-4 py-2 rounded-lg bg-red-600 text-white font-semibold">اتصل بالإسعاف 123</a>
                  </div>
                </div>
              ) : (
                <>
                  <p className="text-sm text-ink"><b>التخصص المقترح:</b> {triage.specialty} · <Badge className={getStatusColor(triage.urgency)}>{triage.urgency === "urgent" ? "عاجل" : "عادي"}</Badge></p>
                  <p className="text-sm text-slate-800">{triage.adviceAr}</p>
                </>
              )}
              {triage.redFlags.length > 0 && <p className="text-xs text-slate-700">علامات انتبهنا لها: {triage.redFlags.join("، ")}</p>}
              {triage.followUpQuestionsAr.length > 0 && <p className="text-xs text-muted">ممكن الدكتور يسألك: {triage.followUpQuestionsAr.join(" · ")}</p>}
              <div dir="ltr"><AIMeta provider={triage.provider} model={triage.model} confidence={triage.confidence} note="Suggestion only — not a diagnosis" /></div>
            </div>
          )}
        </div>
      </Card>

      {msg && (
        <div className={cn("rounded-xl border p-4 flex items-center gap-3 text-sm", msg.ok ? "bg-emerald-50 border-emerald-200 text-emerald-900" : "bg-rose-50 border-rose-200 text-rose-900")} dir="rtl">
          {msg.ok ? <CheckCircle2 className="w-5 h-5" /> : <XCircle className="w-5 h-5" />}{msg.text}
        </div>
      )}

      {triage?.urgency !== "emergency" && (
        <Card title="2. اختار الدكتور والميعاد" icon={<Stethoscope className="w-4 h-4 text-brand-600" />}>
          <div className="flex flex-wrap gap-2 mb-4">
            {specialties.map((s) => (
              <button key={s} onClick={() => setSpecialty(s)} className={cn("px-3 py-1.5 rounded-full text-xs font-medium", specialty === s ? "bg-brand-600 text-white" : "bg-white border border-line text-muted hover:bg-page")}>{s}</button>
            ))}
          </div>
          {doctors.loading ? <Loading /> : (
            <div className="grid md:grid-cols-2 gap-3">
              {list.map((d) => (
                <button key={d.id} onClick={() => setDoctor(d)} className={cn("text-start rounded-xl border p-4 transition-all", doctor?.id === d.id ? "border-emerald-500 ring-2 ring-emerald-500/20" : "border-line hover:border-slate-300")}>
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-700 font-semibold flex items-center justify-center shrink-0">{getInitials(d.name.replace("Dr. ", ""))}</div>
                    <div className="flex-1">
                      <p className="font-semibold text-ink">{d.name}</p>
                      <p className="text-xs text-emerald-700">{d.specialty}</p>
                      <div className="flex items-center gap-3 text-xs text-muted mt-1">
                        {d.rating && <span className="inline-flex items-center gap-1"><Star className="w-3 h-3 fill-amber-400 text-amber-400" />{d.rating}</span>}
                        {d.consultationFee && <span>{d.consultationFee} EGP</span>}
                        <span dir="rtl">{d.workingDays.map((x) => DAYS_AR[x]).join("، ")}</span>
                      </div>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}

          {doctor && (
            <div className="mt-5 border-t border-slate-100 pt-5 space-y-4">
              <div className="grid sm:grid-cols-2 gap-3">
                <Field label="التاريخ"><input type="date" className={inputCls} min={clinicToday()} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
                <Field label="نوع الزيارة">
                  <select className={inputCls} value={type} onChange={(e) => setType(e.target.value as "initial")}><option value="initial">كشف جديد</option><option value="follow-up">متابعة</option></select>
                </Field>
              </div>
              <div>
                <p className="text-xs font-medium text-slate-700 mb-2">المواعيد المتاحة (بتوقيت القاهرة)</p>
                {slots === null ? <Loading /> : slots.length === 0 ? <Empty>الدكتور مش متاح اليوم ده — جرّب يوم تاني.</Empty> : (
                  <div className="flex flex-wrap gap-2">
                    {slots.map((s) => (
                      <button key={s.time} disabled={!s.available} onClick={() => setTime(s.time)} className={cn("px-3 py-1.5 rounded-lg text-xs font-medium border", !s.available ? "bg-slate-100 text-muted line-through cursor-not-allowed" : time === s.time ? "bg-brand-600 text-white border-brand-600" : "bg-white border-line hover:bg-page")}>{s.time}</button>
                    ))}
                  </div>
                )}
              </div>
              <div className="flex justify-end"><Button onClick={book} loading={booking} disabled={!time}>تأكيد الحجز</Button></div>
              <div className="rounded-lg bg-page p-3 text-xs text-slate-700 space-y-2">
                <p>الميعاد بعيد؟ استنى في قائمة الانتظار، ولو حد لغى قبل {date} هنبلغك.</p>
                <label className="flex items-center gap-2"><input type="checkbox" checked={autoBook} onChange={(e) => setAutoBook(e.target.checked)} />احجزلي على طول لو فضي ميعاد (تقدر تلغيه بعدين)</label>
                <Button variant="secondary" onClick={async () => {
                  setMsg(null);
                  try {
                    await api("/api/waitlist", { method: "POST", json: { doctorId: doctor.id, fromDate: clinicToday(), toDate: date, autoBook, reason: symptoms || undefined } });
                    setMsg({ ok: true, text: `انت في قائمة الانتظار مع ${doctor.name} لحد ${date}.` });
                    waits.reload();
                  } catch (e) { setMsg({ ok: false, text: (e as Error).message }); }
                }}>انضم لقائمة الانتظار</Button>
              </div>
            </div>
          )}
        </Card>
      )}

      {!!waits.data?.some((w) => w.status === "waiting" || w.status === "offered") && (
        <Card title="قائمة الانتظار">
          <ul className="divide-y divide-slate-100 text-sm">
            {waits.data.filter((w) => w.status === "waiting" || w.status === "offered").map((w) => (
              <li key={w.id} className="py-2 flex items-center justify-between gap-3">
                <span>{w.specialty ?? (doctors.data?.find((d) => d.id === w.doctorId)?.name ?? "دكتور")} · {w.fromDate} → {w.toDate} · <b>{WAIT_STATUS_AR[w.status] ?? w.status}</b></span>
                {w.status === "waiting" && <button className="text-xs text-rose-600" onClick={async () => { await api(`/api/waitlist/${w.id}`, { method: "DELETE" }); waits.reload(); }}>خروج</button>}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card title="مواعيدك" icon={<Calendar className="w-4 h-4 text-muted" />}>
        {mine.loading ? <Loading /> : !mine.data?.length ? <Empty>مفيش مواعيد.</Empty> : (
          <div className="divide-y divide-slate-100">
            {mine.data.map((a) => (
              <div key={a.id} className="py-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2"><p className="text-sm font-semibold text-ink">{a.doctorName}</p><Badge className={getStatusColor(a.status)}>{a.status}</Badge></div>
                  <p className="text-xs text-muted">{a.doctorSpecialty} · {a.type}</p>
                </div>
                <div className="flex items-center gap-3 text-xs text-muted">
                  <span className="inline-flex items-center gap-1"><Calendar className="w-3.5 h-3.5" />{formatDate(a.scheduledAt)}</span>
                  <span className="inline-flex items-center gap-1"><Clock className="w-3.5 h-3.5" />{formatTime(a.scheduledAt)}</span>
                  {a.payment && <Badge>{PAY_AR[a.payment.status] ?? a.payment.status}{a.payment.refundedEgp ? ` (${a.payment.refundedEgp} ج)` : ""}</Badge>}
                  {["scheduled", "confirmed"].includes(a.status) && !!a.fee && !["paid", "partially_refunded"].includes(a.payment?.status ?? "") && (
                    <button onClick={() => pay(a.id)} className="text-brand-600 hover:underline">ادفع {a.fee} ج</button>
                  )}
                  {["scheduled", "confirmed"].includes(a.status) && new Date(a.scheduledAt) > new Date() && (
                    <>
                      <button onClick={() => setMoving(moving === a.id ? null : a.id)} className="text-brand-600 hover:underline">غير الميعاد</button>
                      <button onClick={() => cancel(a.id)} className="text-rose-600 hover:underline">إلغاء</button>
                    </>
                  )}
                </div>
              </div>
              {moving === a.id && (
                <Reschedule appointmentId={a.id} doctorId={a.doctorId} onCancel={() => setMoving(null)}
                  onDone={(text) => { setMoving(null); setMsg({ ok: true, text }); mine.reload(); }} />
              )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
