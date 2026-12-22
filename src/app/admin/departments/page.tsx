"use client";

import React, { useState } from "react";
import { useLang } from "@/components/shared/AppShell";
import { Building2, Plus, Stethoscope, X } from "lucide-react";
import { departments, hospitals, doctors } from "@/lib/mock-data";
import type { Department } from "@/lib/types";

export default function AdminDepartmentsPage() {
  const { t } = useLang();
  const [deptList, setDeptList] = useState<Department[]>(departments);
  const [showModal, setShowModal] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [hospitalId, setHospitalId] = useState(hospitals[0]?.id || "");

  const getHospitalName = (id: string) =>
    hospitals.find((h) => h.id === id)?.name || "Unknown Hospital";

  const getDoctorCount = (deptId: string) =>
    doctors.filter((d) => d.departmentId === deptId).length;

  const handleAddDepartment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const newDept: Department = {
      id: `dept-${Date.now()}`,
      hospitalId,
      name: name.trim(),
      description: description.trim() || "Clinical department",
    };
    setDeptList((prev) => [...prev, newDept]);
    setName("");
    setDescription("");
    setShowModal(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-ink">{t("Departments", "العيادات والمواعيد")}</h1>
          <p className="text-sm text-muted mt-1">
            Manage hospital departments and view assigned medical staff.
          </p>
        </div>
        <button
          onClick={() => setShowModal(true)}
          className="inline-flex items-center gap-2 px-4 py-2 bg-slate-800 text-white text-sm font-medium rounded-lg hover:bg-slate-700 self-start"
        >
          <Plus className="w-4 h-4" />
          Add Department
        </button>
      </div>

      {/* Departments Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {deptList.map((dept) => {
          const docCount = getDoctorCount(dept.id);
          return (
            <div
              key={dept.id}
              className="bg-white rounded-2xl border border-line p-5 shadow-sm flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="p-2.5 rounded-lg bg-slate-100 text-slate-700">
                    <Building2 className="w-5 h-5" />
                  </div>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700">
                    <Stethoscope className="w-3.5 h-3.5" />
                    {docCount} {docCount === 1 ? "Doctor" : "Doctors"}
                  </span>
                </div>
                <h2 className="mt-4 text-lg font-semibold text-ink">
                  {dept.name}
                </h2>
                <p className="mt-1 text-sm text-muted">
                  {dept.description}
                </p>
              </div>
              <div className="mt-4 pt-3 border-t border-slate-100 text-xs text-muted">
                Hospital:{" "}
                <span className="font-medium text-slate-700">
                  {getHospitalName(dept.hospitalId)}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add Department Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-line shadow-lg w-full max-w-md p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-ink">
                Add New Department
              </h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                aria-label="Close"
                className="p-1 text-muted hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleAddDepartment} className="space-y-4">
              <div>
                <label htmlFor="hospital" className="block text-sm font-medium text-slate-700 mb-1">
                  Hospital
                </label>
                <select id="hospital"
                  value={hospitalId}
                  onChange={(e) => setHospitalId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-400"
                >
                  {hospitals.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="department-name" className="block text-sm font-medium text-slate-700 mb-1">
                  Department Name
                </label>
                <input id="department-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Neurology"
                  className="w-full px-3 py-2 text-sm border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-400"
                />
              </div>
              <div>
                <label htmlFor="description" className="block text-sm font-medium text-slate-700 mb-1">
                  Description
                </label>
                <textarea id="description"
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Brief description of the department..."
                  className="w-full px-3 py-2 text-sm border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-400"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 text-sm font-medium text-muted bg-white border border-line rounded-lg hover:bg-page"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-medium text-white bg-slate-800 rounded-lg hover:bg-slate-700"
                >
                  Create Department
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
