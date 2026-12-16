import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { CLINIC_TZ } from "./time";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDate(date: string | Date): string {
  return new Date(date).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: CLINIC_TZ,
  });
}

export function formatTime(date: string | Date): string {
  return new Date(date).toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: CLINIC_TZ,
  });
}

export function formatDateTime(date: string | Date): string {
  return `${formatDate(date)} at ${formatTime(date)}`;
}

export function getInitials(name: string): string {
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

export function getStatusColor(status: string): string {
  const colors: Record<string, string> = {
    scheduled: "bg-brand-100 text-brand-800",
    confirmed: "bg-green-100 text-green-800",
    "in-progress": "bg-yellow-100 text-yellow-800",
    completed: "bg-emerald-100 text-emerald-800",
    cancelled: "bg-red-100 text-red-800",
    pending: "bg-orange-100 text-orange-800",
    draft: "bg-gray-100 text-gray-800",
    signed: "bg-green-100 text-green-800",
    rejected: "bg-red-100 text-red-800",
    verified: "bg-green-100 text-green-800",
    unverified: "bg-yellow-100 text-yellow-800",
    queued: "bg-brand-100 text-brand-800",
    processing: "bg-purple-100 text-purple-800",
    failed: "bg-red-100 text-red-800",
    "no-show": "bg-rose-100 text-rose-800",
    emergency: "bg-red-600 text-white",
    urgent: "bg-amber-100 text-amber-800",
    routine: "bg-emerald-100 text-emerald-800",
    active: "bg-green-100 text-green-800",
    inactive: "bg-gray-100 text-gray-800",
  };
  return colors[status] || "bg-gray-100 text-gray-800";
}
