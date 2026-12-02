"use client";

import React, { useState } from "react";
import {
  Settings,
  Building2,
  Clock,
  Receipt,
  Shield,
  Save,
  CheckCircle2,
  X,
  Sun,
  Moon,
  Monitor,
  Languages,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { useTheme, type ThemePreference } from "@/context/ThemeContext";
import { useLanguage } from "@/context/LanguageContext";
import type { SupportedLocale } from "@/lib/i18n/translations";
import { Badge } from "@/components/ui/Badge";
import { StaffManagementCard } from "@/components/settings/StaffManagementCard";
import { formatPaise, rupeesToPaise } from "@/lib/money";

export default function SettingsPage() {
  const { currentTenantId, currentRole, plans, shifts, showToast } = useStudySpace();
  const { theme, setTheme } = useTheme();
  const { locale, setLocale } = useLanguage();

  const isZenith = currentTenantId === "tenant-zenith";
  const [libraryName, setLibraryName] = useState(isZenith ? "Zenith Reading Hall" : "Apex Study Library");
  const [receiptPrefix, setReceiptPrefix] = useState(isZenith ? "ZNT" : "APX");
  const [address, setAddress] = useState(isZenith ? "Tower 4, North Campus, Metro Pillar 12" : "Plot 42, Civil Lines, University Circle");
  const [phone, setPhone] = useState(isZenith ? "+91 98765 00002" : "+91 98765 00001");
  const timezone = "Asia/Kolkata (IST +05:30)";

  const [isSaving, setIsSaving] = useState(false);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": currentTenantId,
          "x-user-role": currentRole,
        },
        body: JSON.stringify({
          name: libraryName,
          receiptPrefix,
          address,
          phone,
        }),
      });
      const data = (await res.json()) as { error?: string; success?: boolean };
      if (!res.ok || !data.success) {
        showToast(data.error || "Failed to save library settings.", "error");
        return;
      }
      showToast("Library settings saved and audited successfully.", "success");
    } catch {
      showToast("Network error while saving settings.", "error");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#00A896]/10 text-[#00A896] flex items-center justify-center">
              <Settings className="w-4 h-4" />
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#0D2137]">
              Facility Settings & Policies
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-[#64748B] mt-1">
            Configure library branding, shift operational hours, membership plans, and role permissions.
          </p>
        </div>

        <button
          onClick={handleSaveSettings}
          disabled={isSaving}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#00A896] hover:bg-[#008f80] disabled:opacity-60 text-white text-xs sm:text-sm font-semibold shadow-xs transition-colors self-start sm:self-auto"
        >
          <Save className="w-4 h-4" />
          {isSaving ? "Saving..." : "Save Changes"}
        </button>
      </div>

      {/* Appearance & Language Preferences */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex items-center gap-2 pb-2 border-b border-[#F1F5F9]">
          <Languages className="w-4 h-4 text-[#00A896]" />
          <h2 className="text-sm font-bold text-[#0D2137]">
            Appearance &amp; Language
          </h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-600">
              Interface Language
            </label>
            <div
              role="group"
              aria-label="Language selector"
              className="inline-flex items-center rounded-xl border border-[#E2E8F0] bg-white p-1 text-xs font-semibold"
            >
              {(
                [
                  { code: "en", label: "English" },
                  { code: "mr", label: "मराठी" },
                  { code: "hi", label: "हिन्दी" },
                ] as Array<{ code: SupportedLocale; label: string }>
              ).map((lang) => (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() => setLocale(lang.code)}
                  aria-pressed={locale === lang.code}
                  aria-label={`Switch language to ${lang.label}`}
                  className={`min-h-[38px] px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                    locale === lang.code
                      ? "bg-[#0D2137] text-white"
                      : "text-[#64748B] hover:text-[#0D2137]"
                  }`}
                >
                  {lang.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-600">
              Theme
            </label>
            <div
              role="group"
              aria-label="Theme selector"
              className="inline-flex items-center rounded-xl border border-[#E2E8F0] bg-white p-1 text-xs font-semibold"
            >
              {(
                [
                  { value: "light", label: "Light", icon: Sun },
                  { value: "dark", label: "Dark", icon: Moon },
                  { value: "system", label: "System", icon: Monitor },
                ] as Array<{
                  value: ThemePreference;
                  label: string;
                  icon: React.ComponentType<{ className?: string }>;
                }>
              ).map((opt) => {
                const Icon = opt.icon;
                const active = theme === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setTheme(opt.value)}
                    aria-pressed={active}
                    aria-label={`Switch to ${opt.label} theme`}
                    className={`min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                      active
                        ? "bg-[#00A896] text-white"
                        : "text-[#64748B] hover:text-[#0D2137]"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Library Branding & Tenant Profile */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 space-y-4">
        <div className="flex items-center gap-2 text-[#0D2137]">
          <Building2 className="w-4 h-4 text-[#00A896]" />
          <h2 className="font-bold text-sm">Library Identity & Multi-Tenant Scope</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Library Name</label>
            <input
              type="text"
              value={libraryName}
              onChange={(e) => setLibraryName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-hidden focus:border-[#00A896]"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Receipt Number Prefix</label>
            <input
              type="text"
              value={receiptPrefix}
              onChange={(e) => setReceiptPrefix(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono focus:outline-hidden focus:border-[#00A896]"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Physical Address</label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-hidden focus:border-[#00A896]"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Helpdesk Phone</label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono tabular-nums focus:outline-hidden focus:border-[#00A896]"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-semibold text-slate-700 mb-1">Operational Timezone</label>
            <input
              type="text"
              value={timezone}
              readOnly
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-slate-600 font-mono tabular-nums"
            />
          </div>
        </div>
      </div>

      {/* Shift Operating Hours */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 space-y-4">
        <div className="flex items-center gap-2 text-[#0D2137]">
          <Clock className="w-4 h-4 text-[#00A896]" />
          <h2 className="font-bold text-sm">Shift Schedules & Slot Definitions</h2>
        </div>

        {/* Mobile Shift Cards */}
        <div className="md:hidden divide-y divide-[#F1F5F9]">
          {shifts.map((sh) => (
            <div key={sh.id} className="py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="font-semibold text-sm text-[#0D2137] truncate">
                  {sh.name} <span className="font-mono text-xs text-slate-500">({sh.code})</span>
                </div>
                <div className="text-xs font-mono text-slate-600 mt-0.5">
                  {sh.startTime} - {sh.endTime}
                  {sh.crossesMidnight ? " | Overnight" : ""}
                </div>
              </div>
              <Badge variant="active">ACTIVE</Badge>
            </div>
          ))}
        </div>

        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-400 text-[11px] uppercase tracking-wider">
                <th className="py-2.5 px-3">Shift Name</th>
                <th className="py-2.5 px-3">Code</th>
                <th className="py-2.5 px-3">Operating Window</th>
                <th className="py-2.5 px-3">Midnight Crossing</th>
                <th className="py-2.5 px-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {shifts.map((sh) => (
                <tr key={sh.id}>
                  <td className="py-2.5 px-3 font-semibold text-[#0D2137]">{sh.name}</td>
                  <td className="py-2.5 px-3 font-mono text-slate-500">{sh.code}</td>
                  <td className="py-2.5 px-3 font-mono text-slate-700">{sh.startTime} – {sh.endTime}</td>
                  <td className="py-2.5 px-3">
                    {sh.crossesMidnight ? (
                      <span className="text-amber-600 font-semibold text-[11px]">Yes (22:00 – 06:00)</span>
                    ) : (
                      <span className="text-slate-400 text-[11px]">No</span>
                    )}
                  </td>
                  <td className="py-2.5 px-3">
                    <Badge variant="active">ACTIVE</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Membership Plans Configuration */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 space-y-4">
        <div className="flex items-center gap-2 text-[#0D2137]">
          <Receipt className="w-4 h-4 text-[#00A896]" />
          <h2 className="font-bold text-sm">Membership Plans & Pricing</h2>
        </div>

        {/* Mobile Plan Cards */}
        <div className="md:hidden divide-y divide-[#F1F5F9]">
          {plans.map((pl) => (
            <div key={pl.id} className="py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="font-semibold text-sm text-[#0D2137] truncate">{pl.name}</div>
                <div className="text-xs font-mono tabular-nums text-slate-500 mt-0.5">
                  {pl.durationDays} Days
                </div>
              </div>
              <div className="text-right shrink-0 space-y-1">
                <div className="font-bold font-mono tabular-nums text-sm text-[#0D2137]">
                  {formatPaise(pl.basePricePaise ?? rupeesToPaise(pl.basePrice))}
                </div>
                {pl.popular && <Badge variant="available">POPULAR</Badge>}
              </div>
            </div>
          ))}
        </div>

        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-400 text-[11px] uppercase tracking-wider">
                <th className="py-2.5 px-3">Plan Name</th>
                <th className="py-2.5 px-3">Duration (Days)</th>
                <th className="py-2.5 px-3">Base Fee</th>
                <th className="py-2.5 px-3">Popular Tag</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {plans.map((pl) => (
                <tr key={pl.id}>
                  <td className="py-2.5 px-3 font-semibold text-[#0D2137]">{pl.name}</td>
                  <td className="py-2.5 px-3 text-slate-600 font-mono tabular-nums">{pl.durationDays} Days</td>
                  <td className="py-2.5 px-3 font-bold font-mono tabular-nums text-[#0D2137]">
                    {formatPaise(pl.basePricePaise ?? rupeesToPaise(pl.basePrice))}
                  </td>
                  <td className="py-2.5 px-3">
                    {pl.popular ? <Badge variant="available">POPULAR</Badge> : <span className="text-slate-400">-</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Role-Based Access Control (RBAC) Policies */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-[#0D2137]">
            <Shield className="w-4 h-4 text-purple-600" />
            <h2 className="font-bold text-sm">Access Control & Role Matrix</h2>
          </div>
          <span className="text-xs text-purple-700 bg-purple-50 px-2.5 py-1 rounded-lg border border-purple-200 font-semibold">
            Active Role: {currentRole}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2">
            <h3 className="font-bold text-slate-800">Owner Role Capabilities</h3>
            <ul className="space-y-1.5 text-slate-600 text-[11px]">
              <li className="flex items-center gap-1.5 text-emerald-700">
                <CheckCircle2 className="w-3.5 h-3.5" /> Full access to all operations & reports
              </li>
              <li className="flex items-center gap-1.5 text-emerald-700">
                <CheckCircle2 className="w-3.5 h-3.5" /> Configure plan fees and shift hours
              </li>
              <li className="flex items-center gap-1.5 text-emerald-700">
                <CheckCircle2 className="w-3.5 h-3.5" /> Issue deposit refunds and void transactions
              </li>
              <li className="flex items-center gap-1.5 text-emerald-700">
                <CheckCircle2 className="w-3.5 h-3.5" /> Export financial tax ledgers & CA files
              </li>
            </ul>
          </div>

          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2">
            <h3 className="font-bold text-slate-800">Receptionist / Front-Desk Capabilities</h3>
            <ul className="space-y-1.5 text-slate-600 text-[11px]">
              <li className="flex items-center gap-1.5 text-emerald-700">
                <CheckCircle2 className="w-3.5 h-3.5" /> 1-Click attendance check-in & check-out
              </li>
              <li className="flex items-center gap-1.5 text-emerald-700">
                <CheckCircle2 className="w-3.5 h-3.5" /> New student admissions & receipt generation
              </li>
              <li className="flex items-center gap-1.5 text-emerald-700">
                <CheckCircle2 className="w-3.5 h-3.5" /> End-of-day physical cash drawer closing
              </li>
              <li className="flex items-center gap-1.5 text-slate-500">
                <X className="w-3.5 h-3.5 text-red-500 shrink-0" /> Cannot alter subscription pricing or delete records
              </li>
            </ul>
          </div>
        </div>
      </div>

      {/* Staff Management & Active Sessions */}
      <StaffManagementCard
        tenantId={currentTenantId}
        userRole={currentRole}
        onNotify={showToast}
      />
    </div>
  );
}
