"use client";

import React, { useEffect, useRef, useState } from "react";
import { Send, Siren, Bot, FileText } from "lucide-react";
import { api, useApi } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Button, ErrorBox, PageHeader, inputCls } from "@/components/ui";

interface Msg { id: string; role: "user" | "assistant"; content: string; escalate: boolean; sources: { id: string; label: string }[] }

const SUGGESTIONS = ["الدوا ده آخده قبل الأكل ولا بعده؟", "ميعاد المتابعة امتى؟", "الدكتور قال إيه عن الضغط؟", "ينفع أوقف الدوا لو حسيت إني أحسن؟"];

export default function AssistantPage() {
  const history = useApi<Msg[]>("/api/chat");
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { if (history.data) setMsgs(history.data); }, [history.data]);
  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs]);

  const send = async (message: string) => {
    if (!message.trim()) return;
    setSending(true); setError(null);
    setMsgs((m) => [...m, { id: `tmp-${Date.now()}`, role: "user", content: message, escalate: false, sources: [] }]);
    setText("");
    try { const reply = await api<Msg>("/api/chat", { method: "POST", json: { message } }); setMsgs((m) => [...m, reply]); }
    catch (e) { setError((e as Error).message); } finally { setSending(false); }
  };

  return (
    <div className="space-y-4 max-w-3xl" dir="rtl">
      <PageHeader title="المساعد الذكي بعد الزيارة" subtitle="بيجاوب من ملاحظات دكتورك الموقّعة والروشتة وخطة المتابعة بس. مش بيشخّص ومش بيغير علاج." />
      <div className="bg-white border border-slate-200 rounded-xl p-4 h-[28rem] overflow-y-auto space-y-3">
        {msgs.length === 0 && (
          <div className="text-center text-sm text-slate-500 pt-10 space-y-3">
            <Bot className="w-8 h-8 mx-auto text-indigo-400" />
            <p>اسألني عن علاجك أو تعليمات الدكتور</p>
            <div className="flex flex-wrap justify-center gap-2">{SUGGESTIONS.map((s) => <button key={s} onClick={() => send(s)} className="text-xs px-3 py-1.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">{s}</button>)}</div>
          </div>
        )}
        {msgs.map((m) => (
          <div key={m.id} className={cn("max-w-[85%] rounded-2xl px-4 py-2.5 text-sm", m.role === "user" ? "bg-emerald-600 text-white ms-auto" : m.escalate ? "bg-red-50 border border-red-300 text-red-900" : "bg-slate-100 text-slate-800")}>
            {m.escalate && <p className="font-bold flex items-center gap-1 mb-1"><Siren className="w-4 h-4" />تنبيه طوارئ</p>}
            <p className="whitespace-pre-wrap leading-relaxed">{m.content}</p>
            {m.sources?.length > 0 && <div className="mt-1.5 flex flex-wrap gap-1">{m.sources.map((s) => <span key={s.id} className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded bg-white/70 text-slate-600"><FileText className="w-3 h-3" />{s.label}</span>)}</div>}
            {m.escalate && <a href="tel:123" className="inline-block mt-2 px-3 py-1 rounded-lg bg-red-600 text-white text-xs font-semibold">اتصل 123</a>}
          </div>
        ))}
        <div ref={end} />
      </div>
      <ErrorBox error={error} />
      <form onSubmit={(e) => { e.preventDefault(); send(text); }} className="flex gap-2">
        <input className={inputCls} value={text} onChange={(e) => setText(e.target.value)} placeholder="اكتب سؤالك..." aria-label="سؤالك للمساعد" maxLength={1500} />
        <Button type="submit" loading={sending} disabled={!text.trim()} aria-label="ابعت السؤال"><Send className="w-4 h-4" /></Button>
      </form>
      <p className="text-[11px] text-slate-500">المساعد ممكن يغلط. أي قرار في العلاج لازم يكون من الدكتور. في الطوارئ اتصل 123.</p>
    </div>
  );
}
