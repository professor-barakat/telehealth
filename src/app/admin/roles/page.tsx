"use client";

import React, { useState, useMemo } from "react";
import { useLang } from "@/components/shared/AppShell";
import { ShieldCheck, CheckSquare, Square, RotateCcw } from "lucide-react";
import { roles } from "@/lib/mock-data";
import type { Role } from "@/lib/types";
import { cn } from "@/lib/utils";

export default function AdminRolesPage() {
  const { t } = useLang();
  const [roleList, setRoleList] = useState<Role[]>(roles);

  const allPermissions = useMemo(() => {
    const set = new Set<string>();
    roles.forEach((r) => r.permissions.forEach((p) => set.add(p)));
    return Array.from(set).sort();
  }, []);

  const togglePermission = (roleId: string, permission: string) => {
    setRoleList((prev) =>
      prev.map((role) => {
        if (role.id !== roleId) return role;
        const has = role.permissions.includes(permission);
        return {
          ...role,
          permissions: has
            ? role.permissions.filter((p) => p !== permission)
            : [...role.permissions, permission],
        };
      })
    );
  };

  const resetDefaults = () => {
    setRoleList(roles);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-ink">{t("Roles & Permissions", "الصلاحيات")}</h1>
          <p className="text-sm text-muted mt-1">{t("Configure access control permissions for Patient, Doctor, and Admin roles.", "حدد صلاحيات المريض والطبيب والإدارة.")}</p>
        </div>
        <button
          onClick={resetDefaults}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-slate-700 bg-white border border-line rounded-lg hover:bg-page self-start"
        >
          <RotateCcw className="w-4 h-4" />
          Reset to Defaults
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {roleList.map((role) => (
          <div
            key={role.id}
            className="bg-white rounded-2xl border border-line shadow-sm flex flex-col"
          >
            <div className="p-5 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-lg bg-slate-100 text-slate-700">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-semibold text-ink capitalize">
                    {role.name}
                  </h2>
                  <p className="text-xs text-muted">
                    {role.permissions.length} of {allPermissions.length}{" "}
                    permissions enabled
                  </p>
                </div>
              </div>
            </div>

            <div className="p-4 space-y-2 flex-1">
              {allPermissions.map((perm) => {
                const enabled = role.permissions.includes(perm);
                return (
                  <button
                    key={perm}
                    type="button"
                    onClick={() => togglePermission(role.id, perm)}
                    className={cn(
                      "w-full flex items-center gap-3 px-3 py-2 rounded-lg text-left text-sm transition-colors border",
                      enabled
                        ? "bg-page border-line text-ink"
                        : "bg-white border-transparent text-muted hover:bg-page"
                    )}
                  >
                    {enabled ? (
                      <CheckSquare className="w-4 h-4 text-slate-800 shrink-0" />
                    ) : (
                      <Square className="w-4 h-4 text-slate-300 shrink-0" />
                    )}
                    <span className="font-mono text-xs">{perm}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
