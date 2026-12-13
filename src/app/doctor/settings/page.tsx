"use client";

import { SecurityCard } from "@/components/shared/SecurityCard";
import React, { useState } from "react";
import { User, Clock, Plus, Trash2, CheckCircle2 } from "lucide-react";
import { doctorAvailability as initialAvailability } from "@/lib/mock-data";
import { DoctorAvailability } from "@/lib/types";

const dayNames = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

export default function DoctorSettingsPage() {
  const [name, setName] = useState("Dr. Sarah El-Masry");
  const [specialty, setSpecialty] = useState("Internal Medicine");
  const [licenseNumber, setLicenseNumber] = useState("EG-MED-44821");
  const [fee, setFee] = useState("350");
  const [slots, setSlots] = useState<DoctorAvailability[]>(initialAvailability);
  const [saved, setSaved] = useState(false);

  const [newDay, setNewDay] = useState(1);
  const [newStart, setNewStart] = useState("09:00");
  const [newEnd, setNewEnd] = useState("13:00");

  const handleAddSlot = () => {
    setSlots((prev) => [
      ...prev,
      {
        id: `av-${Date.now()}`,
        doctorId: "doc1",
        dayOfWeek: newDay,
        startTime: newStart,
        endTime: newEnd,
        slotDuration: 30,
      },
    ]);
  };

  const handleRemoveSlot = (id: string) => {
    setSlots((prev) => prev.filter((s) => s.id !== id));
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          Profile & Availability Settings
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Manage your clinical profile and weekly telehealth consultation slots
        </p>
      </div>

      {saved && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-xl flex items-center gap-2 text-sm font-medium">
          <CheckCircle2 className="w-4 h-4" />
          Profile settings saved successfully.
        </div>
      )}

      {/* Doctor Profile */}
      <form
        onSubmit={handleSaveProfile}
        className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4"
      >
        <div className="flex items-center gap-2 text-slate-900 font-semibold border-b border-slate-200 pb-3">
          <User className="w-5 h-5 text-blue-600" />
          <h2>Clinician Profile</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Full Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Specialty
            </label>
            <input
              type="text"
              value={specialty}
              onChange={(e) => setSpecialty(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Medical License Number
            </label>
            <input
              type="text"
              value={licenseNumber}
              onChange={(e) => setLicenseNumber(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Consultation Fee (EGP)
            </label>
            <input
              type="number"
              value={fee}
              onChange={(e) => setFee(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 transition-colors"
          >
            Save Profile
          </button>
        </div>
      </form>

      {/* Availability Slots */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-5">
        <div className="flex items-center gap-2 text-slate-900 font-semibold border-b border-slate-200 pb-3">
          <Clock className="w-5 h-5 text-blue-600" />
          <h2>Weekly Availability Slots</h2>
        </div>

        <div className="flex flex-wrap items-end gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Day of Week
            </label>
            <select
              value={newDay}
              onChange={(e) => setNewDay(Number(e.target.value))}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {dayNames.map((d, idx) => (
                <option key={d} value={idx}>
                  {d}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Start Time
            </label>
            <input
              type="time"
              value={newStart}
              onChange={(e) => setNewStart(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              End Time
            </label>
            <input
              type="time"
              value={newEnd}
              onChange={(e) => setNewEnd(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            />
          </div>
          <button
            type="button"
            onClick={handleAddSlot}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 transition-colors"
          >
            <Plus className="w-4 h-4" />
            Add Slot
          </button>
        </div>

        <div className="divide-y divide-slate-200">
          {slots.map((slot) => (
            <div
              key={slot.id}
              className="py-3 flex items-center justify-between text-sm"
            >
              <div>
                <span className="font-semibold text-slate-900">
                  {dayNames[slot.dayOfWeek] || "Day"}
                </span>{" "}
                <span className="text-slate-600">
                  • {slot.startTime} – {slot.endTime} ({slot.slotDuration} min
                  slots)
                </span>
              </div>
              <button
                type="button"
                onClick={() => handleRemoveSlot(slot.id)}
                className="text-rose-600 hover:text-rose-700 p-1.5 rounded-lg hover:bg-rose-50 transition-colors"
                title="Remove slot"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </div>
      <SecurityCard />
    </div>
  );
}
