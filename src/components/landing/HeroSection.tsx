"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Clock,
  Globe,
  IndianRupee,
  LayoutGrid,
  QrCode,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from "lucide-react";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";

interface HeroSectionProps {
  onOpenLeadModal: () => void;
}

type PreviewSurfaceId = "seats" | "cash" | "public" | "kiosk";
type SampleShiftId = "MORNING" | "AFTERNOON" | "NIGHT";

interface SampleSeat {
  seatCode: string;
  zone: "Silent Cabin" | "Women-Only";
  shifts: Record<
    SampleShiftId,
    { status: "occupied" | "free" | "hold"; occupant?: string; expiry?: string }
  >;
}

const SAMPLE_SHIFTS: { id: SampleShiftId; label: string; timing: string; occRate: string }[] = [
  { id: "MORNING", label: "Morning 06-14", timing: "06:00 AM - 02:00 PM", occRate: "88%" },
  { id: "AFTERNOON", label: "Afternoon 14-22", timing: "02:00 PM - 10:00 PM", occRate: "54%" },
  { id: "NIGHT", label: "Night 22-06", timing: "10:00 PM - 06:00 AM", occRate: "36%" },
];

const SAMPLE_SEATS: SampleSeat[] = [
  {
    seatCode: "S-01",
    zone: "Silent Cabin",
    shifts: {
      MORNING: { status: "occupied", occupant: "Aarav K.", expiry: "24 days left" },
      AFTERNOON: { status: "free" },
      NIGHT: { status: "occupied", occupant: "Kabir M.", expiry: "11 days left" },
    },
  },
  {
    seatCode: "S-02",
    zone: "Silent Cabin",
    shifts: {
      MORNING: { status: "occupied", occupant: "Rohan P.", expiry: "Due in 2d" },
      AFTERNOON: { status: "occupied", occupant: "Meera N.", expiry: "19 days left" },
      NIGHT: { status: "free" },
    },
  },
  {
    seatCode: "S-03",
    zone: "Silent Cabin",
    shifts: {
      MORNING: { status: "free" },
      AFTERNOON: { status: "hold", occupant: "10m Online Hold" },
      NIGHT: { status: "free" },
    },
  },
  {
    seatCode: "S-04",
    zone: "Women-Only",
    shifts: {
      MORNING: { status: "occupied", occupant: "Ananya D.", expiry: "28 days left" },
      AFTERNOON: { status: "free" },
      NIGHT: { status: "occupied", occupant: "Neha S.", expiry: "15 days left" },
    },
  },
  {
    seatCode: "S-05",
    zone: "Women-Only",
    shifts: {
      MORNING: { status: "occupied", occupant: "Pooja R.", expiry: "8 days left" },
      AFTERNOON: { status: "occupied", occupant: "Kavya T.", expiry: "21 days left" },
      NIGHT: { status: "free" },
    },
  },
  {
    seatCode: "S-06",
    zone: "Silent Cabin",
    shifts: {
      MORNING: { status: "free" },
      AFTERNOON: { status: "free" },
      NIGHT: { status: "occupied", occupant: "Dev V.", expiry: "17 days left" },
    },
  },
];

const TELEMETRY_ITEMS = [
  {
    metric: "0%",
    label: "Shift-Sharing Collisions",
    detail: "PostgreSQL overlap locks block double-booked desks",
  },
  {
    metric: "100%",
    label: "Paise-Exact Accounting",
    detail: "Split cash drawers, UPI verification, and GST invoices",
  },
  {
    metric: "15 min",
    label: "First Hall Go-Live",
    detail: "Build rooms, shift templates, and import Excel registers",
  },
  {
    metric: "4 Surfaces",
    label: "Connected Workspace",
    detail: "Desk OS, Public Branch Page, Student App, QR Kiosk",
  },
];

export function HeroSection({ onOpenLeadModal }: HeroSectionProps) {
  const [activeSurface, setActiveSurface] = useState<PreviewSurfaceId>("seats");
  const [activeShift, setActiveShift] = useState<SampleShiftId>("MORNING");
  const [selectedSeatCode, setSelectedSeatCode] = useState<string>("S-01");

  const selectedSeat =
    SAMPLE_SEATS.find((seat) => seat.seatCode === selectedSeatCode) ?? SAMPLE_SEATS[0];
  const selectedSeatSlot = selectedSeat.shifts[activeShift];
  const shiftMeta =
    SAMPLE_SHIFTS.find((s) => s.id === activeShift) ?? SAMPLE_SHIFTS[0];

  return (
    <>
      <section className="bg-page border-b border-line">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            {/* Left Editorial Column */}
            <div className="lg:col-span-6 space-y-6">
              <div className="space-y-3">
                <p className="inline-flex items-center gap-2 text-overline font-semibold uppercase tracking-wider text-accent">
                  <span className="w-1.5 h-1.5 rounded-full bg-brand" aria-hidden="true" />
                  Built for Indian Reading Rooms and Study Hubs
                </p>

                <h1 className="text-3xl sm:text-4xl lg:text-5xl font-semibold tracking-tight text-fg leading-tight">
                  Run Every Shift, Seat, and Rupee From One Operating System.
                </h1>

                <p className="text-base sm:text-lg text-fg-2 max-w-xl leading-relaxed">
                  Replace spiral registers and disconnected spreadsheets. Synchronize
                  multi-shift seat maps, paise-exact UPI and cash closings,
                  anti-proxy QR attendance, and your live public admissions page.
                </p>
              </div>

              {/* Primary & Secondary CTAs */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <Button
                  type="button"
                  variant="primary"
                  size="lg"
                  onClick={onOpenLeadModal}
                  className="justify-center min-h-12"
                >
                  Start 14-Day Free Trial
                  <ArrowRight className="w-4 h-4" />
                </Button>

                <Link
                  href="/request-demo"
                  className={buttonClasses({
                    variant: "secondary",
                    size: "lg",
                    className: "justify-center min-h-12",
                  })}
                >
                  Book Guided Demo
                </Link>
              </div>

              {/* Domain Reassurance Strip */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1 text-caption font-medium text-fg-3">
                <span>No credit card required</span>
                <span
                  className="w-1 h-1 rounded-full bg-line-strong"
                  aria-hidden="true"
                />
                <span>Pre-load 12 sample students or start empty</span>
                <span
                  className="w-1 h-1 rounded-full bg-line-strong"
                  aria-hidden="true"
                />
                <span>EN, HI, and MR student interface</span>
              </div>
            </div>

            {/* Right Interactive Live Console Preview */}
            <div className="lg:col-span-6">
              <div className="rounded-container bg-surface border border-line elevation-2 overflow-hidden">
                {/* Preview Console Header */}
                <div className="px-4 py-3 bg-sunken/70 border-b border-line flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-secondary font-semibold text-fg truncate">
                      Apex Study Hub
                    </span>
                    <span className="font-mono text-caption text-fg-3 px-1.5 py-0.5 rounded-tag bg-surface border border-line">
                      APX-01
                    </span>
                    <Badge variant="neutral">Karol Bagh</Badge>
                  </div>

                  {/* Surface Switcher */}
                  <div
                    role="tablist"
                    aria-label="Live workspace preview surfaces"
                    className="flex flex-wrap items-center gap-1"
                  >
                    {(
                      [
                        { id: "seats", label: "Seat Map", icon: LayoutGrid },
                        { id: "cash", label: "Cash Closing", icon: IndianRupee },
                        { id: "public", label: "Public Page", icon: Globe },
                        { id: "kiosk", label: "QR & App", icon: QrCode },
                      ] as const
                    ).map((tab) => {
                      const Icon = tab.icon;
                      const active = activeSurface === tab.id;
                      return (
                        <Button
                          key={tab.id}
                          type="button"
                          variant={active ? "primary" : "secondary"}
                          size="sm"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setActiveSurface(tab.id)}
                          className={`!min-h-8 !px-2.5 !py-1 !rounded-tag !text-caption !font-semibold ${
                            active
                              ? "!bg-accent !text-on-accent !border-accent"
                              : "!bg-surface !text-fg-2 !border-line hover:!text-fg"
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5 shrink-0" />
                          <span>{tab.label}</span>
                        </Button>
                      );
                    })}
                  </div>
                </div>

                {/* Preview Canvas */}
                <div className="p-4 sm:p-5 bg-surface space-y-4">
                  {activeSurface === "seats" && (
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {SAMPLE_SHIFTS.map((shift) => {
                            const selected = activeShift === shift.id;
                            return (
                              <Button
                                key={shift.id}
                                type="button"
                                variant={selected ? "primary" : "ghost"}
                                size="sm"
                                onClick={() => setActiveShift(shift.id)}
                                className={`!min-h-8 !px-2.5 !py-1 !rounded-control !text-caption !font-medium ${
                                  selected
                                    ? "!bg-night !text-white !border-night hover:!bg-night"
                                    : "!border-transparent !bg-sunken !text-fg-2 hover:!text-fg"
                                }`}
                              >
                                {shift.label}
                              </Button>
                            );
                          })}
                        </div>
                        <span className="num-tabular text-caption font-semibold text-accent">
                          {shiftMeta.occRate} shift occupancy
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2.5">
                        {SAMPLE_SEATS.map((seat) => {
                          const slot = seat.shifts[activeShift];
                          const isSelected = seat.seatCode === selectedSeat.seatCode;
                          const statusStyle =
                            slot.status === "occupied"
                              ? "!bg-sunken !border-line !text-fg"
                              : slot.status === "hold"
                                ? "!bg-warn-bg !border-warn/40 !text-warn"
                                : "!bg-ok-bg !border-ok/35 !text-ok";
                          return (
                            <Button
                              key={seat.seatCode}
                              type="button"
                              variant="ghost"
                              onClick={() => setSelectedSeatCode(seat.seatCode)}
                              className={`!h-auto !p-2.5 !rounded-seat border !flex !flex-col !items-stretch !text-left !font-normal transition-all ${statusStyle} ${
                                isSelected ? "ring-2 ring-accent ring-offset-1" : ""
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1 w-full">
                                <span className="font-mono text-caption font-semibold">
                                  {seat.seatCode}
                                </span>
                                <span className="text-overline uppercase tracking-wide font-semibold">
                                  {slot.status === "free"
                                    ? "Free"
                                    : slot.status === "hold"
                                      ? "Hold"
                                      : "Busy"}
                                </span>
                              </div>
                              <p className="text-caption truncate mt-1 w-full">
                                {slot.occupant ?? "Available desk"}
                              </p>
                            </Button>
                          );
                        })}
                      </div>

                      {/* Inspected Seat Details */}
                      <div className="p-3 rounded-control bg-page border border-line flex flex-wrap items-center justify-between gap-2">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-caption font-semibold text-fg">
                              Desk {selectedSeat.seatCode}
                            </span>
                            <Badge variant="neutral">{selectedSeat.zone}</Badge>
                          </div>
                          <p className="text-caption text-fg-2">
                            {shiftMeta.timing}:{" "}
                            {selectedSeatSlot.status === "occupied"
                              ? `Assigned to ${selectedSeatSlot.occupant} (${selectedSeatSlot.expiry})`
                              : selectedSeatSlot.status === "hold"
                                ? "Held for 10 min during public self-admission"
                                : "Open to assign without touching other shifts"}
                          </p>
                        </div>
                        <Badge
                          variant={
                            selectedSeatSlot.status === "free"
                              ? "available"
                              : selectedSeatSlot.status === "hold"
                                ? "expiring"
                                : "neutral"
                          }
                        >
                          {selectedSeatSlot.status === "free"
                            ? "Ready to Admit"
                            : selectedSeatSlot.status === "hold"
                              ? "10m Hold Active"
                              : "Collision Protected"}
                        </Badge>
                      </div>
                    </div>
                  )}

                  {activeSurface === "cash" && (
                    <div className="space-y-3.5">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-overline uppercase tracking-wider font-semibold text-fg-3">
                            Blind Shift Handover
                          </p>
                          <p className="text-row font-semibold text-fg">
                            Today&apos;s Split Ledger Summary
                          </p>
                        </div>
                        <Badge variant="active">Owner PIN Matched</Badge>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="p-3 rounded-control bg-page border border-line">
                          <span className="text-caption text-fg-3">Physical Cash Drawer</span>
                          <p className="text-xl font-semibold text-fg num-tabular mt-0.5">
                            ₹4,200.00
                          </p>
                          <span className="text-caption text-ok font-medium">
                            Counted by desk: ₹4,200.00
                          </span>
                        </div>
                        <div className="p-3 rounded-control bg-page border border-line">
                          <span className="text-caption text-fg-3">Verified UPI and Card</span>
                          <p className="text-xl font-semibold text-fg num-tabular mt-0.5">
                            ₹16,700.00
                          </p>
                          <span className="text-caption text-fg-2">
                            11 receipts reconciled
                          </span>
                        </div>
                      </div>

                      <div className="p-3 rounded-control bg-sunken border border-line space-y-2">
                        <div className="flex items-center justify-between text-caption">
                          <span className="font-mono font-semibold text-fg">R-2041</span>
                          <span className="text-fg-2">Vikram J. — Morning Pass + Locker</span>
                          <span className="num-tabular font-semibold text-fg">₹1,700.00</span>
                        </div>
                        <div className="flex items-center justify-between text-caption border-t border-line pt-2">
                          <span className="font-mono font-semibold text-fg">R-2040</span>
                          <span className="text-fg-2">Priya S. — Refundable Deposit</span>
                          <span className="num-tabular font-semibold text-fg">₹500.00</span>
                        </div>
                      </div>
                    </div>
                  )}

                  {activeSurface === "public" && (
                    <div className="space-y-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-caption text-accent font-semibold">
                            studyspace.app/b/apex-karol-bagh
                          </p>
                          <p className="text-row font-semibold text-fg">
                            Shareable Google Maps and Gate QR Storefront
                          </p>
                        </div>
                        <Badge variant="active">Published Live</Badge>
                      </div>

                      <div className="p-3.5 rounded-control bg-page border border-line space-y-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="active">Women-Only Zone</Badge>
                          <Badge variant="neutral">CCTV Covered</Badge>
                          <Badge variant="neutral">06:00 AM - 11:00 PM</Badge>
                        </div>

                        <div className="grid grid-cols-3 gap-2 text-center">
                          <div className="p-2 rounded-control bg-surface border border-line">
                            <span className="text-caption text-fg-3 block">Morning</span>
                            <span className="num-tabular text-secondary font-semibold text-warn">
                              2 left
                            </span>
                          </div>
                          <div className="p-2 rounded-control bg-surface border border-line">
                            <span className="text-caption text-fg-3 block">Afternoon</span>
                            <span className="num-tabular text-secondary font-semibold text-ok">
                              24 free
                            </span>
                          </div>
                          <div className="p-2 rounded-control bg-surface border border-line">
                            <span className="text-caption text-fg-3 block">Night Owl</span>
                            <span className="num-tabular text-secondary font-semibold text-fg-2">
                              Waitlist
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between pt-1 border-t border-line text-caption">
                          <span className="text-fg-2">
                            Plans from <strong className="num-tabular text-fg">₹1,200/mo</strong>
                          </span>
                          <span className="font-medium text-accent">
                            OTP + 10m Seat Hold Self-Join
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  {activeSurface === "kiosk" && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="p-3.5 rounded-control bg-page border border-line space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-overline uppercase tracking-wider font-semibold text-fg-3">
                            Gate Kiosk Mode
                          </span>
                          <Badge variant="active">90s HMAC QR</Badge>
                        </div>
                        <div className="flex items-center gap-3">
                          <div className="w-12 h-12 rounded-control bg-navy text-white flex items-center justify-center shrink-0">
                            <QrCode className="w-7 h-7" />
                          </div>
                          <div className="space-y-0.5">
                            <p className="text-secondary font-semibold text-fg">
                              Anti-Proxy Door Scan
                            </p>
                            <p className="text-caption text-fg-2 flex items-center gap-1">
                              <Clock className="w-3 h-3 text-brand" />
                              <span className="num-tabular">Rotates every 90s</span>
                            </p>
                          </div>
                        </div>
                        <p className="text-caption text-ok font-medium">
                          Checked in: Ananya D. (S-04) at 06:04 AM
                        </p>
                      </div>

                      <div className="p-3.5 rounded-control bg-page border border-line space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-overline uppercase tracking-wider font-semibold text-fg-3">
                            Student PWA (/student)
                          </span>
                          <Badge variant="neutral">EN / HI / MR</Badge>
                        </div>
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-control bg-accent-soft text-accent flex items-center justify-center shrink-0">
                            <Smartphone className="w-5 h-5" />
                          </div>
                          <div className="space-y-0.5">
                            <p className="text-secondary font-semibold text-fg">
                              Self-Serve Student App
                            </p>
                            <p className="text-caption text-fg-2">
                              Active pass, receipts, pause request
                            </p>
                          </div>
                        </div>
                        <p className="text-caption text-fg-2 flex items-center gap-1.5">
                          <ShieldCheck className="w-3.5 h-3.5 text-brand shrink-0" />
                          Invite-link onboarding + device cap guard
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Footer line inside preview */}
                  <div className="pt-2 border-t border-line flex items-center justify-between gap-2 text-caption text-fg-3">
                    <span className="inline-flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-brand shrink-0" />
                      Live trial comes ready with 12 realistic students
                    </span>
                    <Button
                      type="button"
                      variant="link"
                      size="sm"
                      onClick={onOpenLeadModal}
                      className="!min-h-0 !h-auto !p-0 whitespace-nowrap"
                    >
                      Try Workspace
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Hairline Architecture Telemetry Strip */}
      <section aria-label="Platform Engineering Guarantees" className="bg-surface border-b border-line">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px bg-line border-x border-line">
            {TELEMETRY_ITEMS.map((item) => (
              <div key={item.label} className="bg-surface py-5 sm:py-6 px-5">
                <div className="text-2xl sm:text-3xl font-semibold text-fg num-tabular tracking-tight">
                  {item.metric}
                </div>
                <div className="text-secondary font-semibold text-fg mt-1">
                  {item.label}
                </div>
                <p className="text-caption text-fg-2 mt-0.5 leading-relaxed">
                  {item.detail}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
