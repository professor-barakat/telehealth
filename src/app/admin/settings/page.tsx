"use client";

import { SecurityCard } from "@/components/shared/SecurityCard";
import { useLang } from "@/components/shared/AppShell";
import React, { useState } from "react";
import { Save, Building, Shield, Cpu, CheckCircle2 } from "lucide-react";
import { hospitals } from "@/lib/mock-data";

export default function AdminSettingsPage() {
  const { t } = useLang();
  const [hospitalName, setHospitalName] = useState(
    hospitals[0]?.name || "Cairo TeleHealth Medical Center"
  );
  const [hospitalPhone, setHospitalPhone] = useState(
    hospitals[0]?.phone || "+20 2 2735 0000"
  );
  const [retentionDays, setRetentionDays] = useState("2555");
  const [auditRetentionDays, setAuditRetentionDays] = useState("3650");
  const [aiProvider, setAiProvider] = useState("openai");
  const [aiModel, setAiModel] = useState("gpt-4o");
  const [saved, setSaved] = useState(false);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-ink">{t("System Settings", "إعدادات النظام")}</h1>
        <p className="text-sm text-muted mt-1">
          Configure hospital profile, data retention policies, and AI provider
          settings.
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Hospital Settings */}
        <div className="bg-white rounded-2xl border border-line p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-2 text-ink font-semibold">
            <Building className="w-5 h-5 text-slate-700" />
            <h2>Hospital Information</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="hospital-name" className="block text-sm font-medium text-slate-700 mb-1">
                Hospital Name
              </label>
              <input id="hospital-name"
                type="text"
                value={hospitalName}
                onChange={(e) => setHospitalName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-400"
              />
            </div>
            <div>
              <label htmlFor="contact-phone" className="block text-sm font-medium text-slate-700 mb-1">
                Contact Phone
              </label>
              <input id="contact-phone"
                type="text"
                value={hospitalPhone}
                onChange={(e) => setHospitalPhone(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-400"
              />
            </div>
          </div>
        </div>

        {/* Retention Policy */}
        <div className="bg-white rounded-2xl border border-line p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-2 text-ink font-semibold">
            <Shield className="w-5 h-5 text-slate-700" />
            <h2>Data Retention Policy</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="clinical-records-retention-days" className="block text-sm font-medium text-slate-700 mb-1">
                Clinical Records Retention (Days)
              </label>
              <input id="clinical-records-retention-days"
                type="number"
                value={retentionDays}
                onChange={(e) => setRetentionDays(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-400"
              />
            </div>
            <div>
              <label htmlFor="audit-logs-retention-days" className="block text-sm font-medium text-slate-700 mb-1">
                Audit Logs Retention (Days)
              </label>
              <input id="audit-logs-retention-days"
                type="number"
                value={auditRetentionDays}
                onChange={(e) => setAuditRetentionDays(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-400"
              />
            </div>
          </div>
        </div>

        {/* AI Provider Settings */}
        <div className="bg-white rounded-2xl border border-line p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-2 text-ink font-semibold">
            <Cpu className="w-5 h-5 text-slate-700" />
            <h2>AI Provider Settings</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="primary-ai-provider" className="block text-sm font-medium text-slate-700 mb-1">
                Primary AI Provider
              </label>
              <select id="primary-ai-provider"
                value={aiProvider}
                onChange={(e) => setAiProvider(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-400"
              >
                <option value="openai">OpenAI Clinical API</option>
                <option value="azure">Azure OpenAI (HIPAA)</option>
                <option value="anthropic">Anthropic Claude</option>
              </select>
            </div>
            <div>
              <label htmlFor="default-model" className="block text-sm font-medium text-slate-700 mb-1">
                Default Model
              </label>
              <input id="default-model"
                type="text"
                value={aiModel}
                onChange={(e) => setAiModel(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-400"
              />
            </div>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <button
            type="submit"
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-slate-800 text-white text-sm font-medium rounded-lg hover:bg-slate-700"
          >
            <Save className="w-4 h-4" />
            Save Settings
          </button>
          {saved && (
            <span className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-700">
              <CheckCircle2 className="w-4 h-4" />
              Settings saved (local state).
            </span>
          )}
        </div>
      </form>
      <SecurityCard />
    </div>
  );
}
