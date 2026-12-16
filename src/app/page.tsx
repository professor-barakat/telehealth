import Link from "next/link";
import {
  HeartPulse,
  UserRound,
  Stethoscope,
  ShieldCheck,
  ArrowRight,
  Sparkles,
  Video,
  FileText,
} from "lucide-react";

export default function HomePage() {
  const portals = [
    {
      title: "Patient App",
      titleAr: "تطبيق المريض",
      description:
        "Book appointments, fill AI-structured intake forms, upload lab reports, join video consultations, and view your medical history.",
      href: "/login",
      icon: <UserRound className="w-7 h-7 text-brand-600" />,
      bg: "bg-emerald-50 border-emerald-200 hover:border-emerald-400",
      btn: "bg-brand-600 hover:bg-brand-700 text-white",
      features: ["Book Appointments", "AI Intake & Uploads", "Video Call & History"],
    },
    {
      title: "Doctor Workspace",
      titleAr: "مساحة عمل الطبيب",
      description:
        "Review today's schedule, read AI pre-visit briefs, conduct video calls with live transcripts, and sign AI-drafted SOAP notes.",
      href: "/login",
      icon: <Stethoscope className="w-7 h-7 text-brand-600" />,
      bg: "bg-brand-50 border-brand-200 hover:border-brand-400",
      btn: "bg-brand-600 hover:bg-brand-700 text-white",
      features: ["Pre-Visit AI Briefs", "Live Transcript Copilot", "SOAP Draft & Rx"],
    },
    {
      title: "Admin Console",
      titleAr: "لوحة تحكم الإدارة",
      description:
        "Manage staff, patients, departments, roles & permissions, monitor the 8 AI services, and inspect system audit logs.",
      href: "/login",
      icon: <ShieldCheck className="w-7 h-7 text-slate-700" />,
      bg: "bg-slate-100 border-slate-200 hover:border-slate-400",
      btn: "bg-slate-800 hover:bg-slate-900 text-white",
      features: ["Users & Roles", "AI Jobs Monitor", "Audit Logs"],
    },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white">
      {/* Header */}
      <header className="border-b border-slate-200 bg-white/80 backdrop-blur-sm sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-brand-600 text-white rounded-lg">
              <HeartPulse className="w-5 h-5" />
            </div>
            <div>
              <span className="font-bold text-slate-900 text-lg">TeleHealth</span>
              <span className="ml-2 text-xs font-medium px-2 py-0.5 rounded-full bg-brand-100 text-brand-700">
                Phase 2
              </span>
            </div>
          </div>
          <div className="text-xs text-slate-500 hidden sm:block">
            Graduation Project · Cairo University Hospital Pilot
          </div>
        </div>
      </header>

      {/* Hero */}
      <main className="max-w-6xl mx-auto px-6 py-14">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-medium mb-4">
            <Sparkles className="w-3.5 h-3.5" />
            <span>8 AI-Assisted Clinical Services · Human-in-the-Loop</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold text-slate-900 tracking-tight mb-4">
            Telehealth Platform
          </h1>
          <p className="text-slate-600 text-base">
            Sign in to the Patient App, Doctor Workspace, or Admin Console. Each portal is protected by
            role-based access; demo accounts are listed on the sign-in page.
          </p>
        </div>

        {/* 3 Portals Grid */}
        <div className="grid md:grid-cols-3 gap-6 mb-14">
          {portals.map((portal) => (
            <div
              key={portal.title}
              className={`rounded-2xl border p-6 flex flex-col justify-between transition-all ${portal.bg}`}
            >
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div className="p-3 bg-white rounded-xl shadow-sm">
                    {portal.icon}
                  </div>
                  <span className="text-xs font-medium text-slate-500">
                    {portal.titleAr}
                  </span>
                </div>
                <h2 className="text-xl font-bold text-slate-900 mb-2">
                  {portal.title}
                </h2>
                <p className="text-sm text-slate-600 mb-5 leading-relaxed">
                  {portal.description}
                </p>
                <ul className="space-y-2 mb-6">
                  {portal.features.map((f) => (
                    <li
                      key={f}
                      className="text-xs font-medium text-slate-700 flex items-center gap-2"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                      {f}
                    </li>
                  ))}
                </ul>
              </div>
              <Link
                href={portal.href}
                className={`w-full py-2.5 px-4 rounded-xl font-medium text-sm flex items-center justify-center gap-2 transition-colors ${portal.btn}`}
              >
                <span>Sign in to {portal.title}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          ))}
        </div>

        {/* Quick Architecture Highlights */}
        <div className="grid sm:grid-cols-3 gap-4 border-t border-slate-200 pt-8 text-center">
          <div className="p-4">
            <Video className="w-5 h-5 text-brand-600 mx-auto mb-2" />
            <h3 className="text-sm font-semibold text-slate-900">WebRTC Video + AI 4</h3>
            <p className="text-xs text-slate-500 mt-1">
              Live consultation with consent-based transcription & running summary.
            </p>
          </div>
          <div className="p-4">
            <Sparkles className="w-5 h-5 text-brand-600 mx-auto mb-2" />
            <h3 className="text-sm font-semibold text-slate-900">Drafts First</h3>
            <p className="text-xs text-slate-500 mt-1">
              AI never diagnoses or prescribes. Every output is a draft until signed.
            </p>
          </div>
          <div className="p-4">
            <FileText className="w-5 h-5 text-slate-700 mx-auto mb-2" />
            <h3 className="text-sm font-semibold text-slate-900">Full Auditability</h3>
            <p className="text-xs text-slate-500 mt-1">
              Every action, AI job, and clinical sign-off is logged for oversight.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
