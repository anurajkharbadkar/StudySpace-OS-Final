"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Clock, Download, History } from "lucide-react";
import type { AttendanceRecord, Seat, Student } from "@/types";
import { useModuleSort } from "@/hooks/useModuleSort";
import {
  sortAttendanceLedger,
  type AttendanceLedgerSortKey,
} from "@/lib/domain/sorting";
import {
  filterAttendanceLedger,
  formatLedgerDuration,
  getAttendanceEventPresentation,
  inferAttendanceBranchId,
  isAttendanceOverstay,
  matchesAttendancePeriod,
  summarizeAttendanceLedger,
  type AttendanceLedgerEventFilter,
  type AttendanceLedgerPeriod,
} from "@/lib/domain/attendance-ledger";
import {
  formatDayGroupLabel,
  formatShortDate,
  maskPhone,
} from "@/lib/domain/formatters";
import { SummaryStrip } from "@/components/ui/SummaryStrip";
import { ControlsRow } from "@/components/ui/ControlsRow";
import { SelectDropdown } from "@/components/ui/Dropdown";
import { Section } from "@/components/ui/Section";
import { EmptyState } from "@/components/ui/EmptyState";
import { RecordRow } from "@/components/ui/RecordRow";
import { EntityCell, SeatPill } from "@/components/ui/DataTable";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { MobileDetailSheet } from "@/components/ui/MobileDetailSheet";

const PAGE_SIZE = 25;

const PERIOD_OPTIONS: Array<{ value: AttendanceLedgerPeriod; label: string }> = [
  { value: "ALL", label: "All dates" },
  { value: "TODAY", label: "Today" },
  { value: "7D", label: "Last 7d" },
  { value: "30D", label: "Last 30d" },
];

interface AttendanceLedgerTabProps {
  attendance: AttendanceRecord[];
  students: Student[];
  seats: Seat[];
  currentBranchId?: string;
  userId?: string | null;
  todayIso: string;
  isHydrating: boolean;
  canExportCsv: boolean;
  onExportCsv: () => void;
  onSwitchToInside?: () => void;
}

/**
 * Searchable, filterable chronological history ledger of all attendance check-ins and check-outs.
 */
export function AttendanceLedgerTab({
  attendance,
  students,
  seats,
  currentBranchId,
  userId,
  todayIso,
  isHydrating,
  canExportCsv,
  onExportCsv,
  onSwitchToInside,
}: AttendanceLedgerTabProps) {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState("");
  const [eventFilter, setEventFilter] =
    useState<AttendanceLedgerEventFilter>("ALL");
  const [period, setPeriod] = useState<AttendanceLedgerPeriod>("ALL");
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);
  const [selectedRecord, setSelectedRecord] =
    useState<AttendanceRecord | null>(null);

  const { sortKey, defaultKey, setSortKey, resetSort } =
    useModuleSort<AttendanceLedgerSortKey>({
      moduleKey: "attendanceLedger",
      userId,
      defaultKey: "newest",
    });

  const studentsById = useMemo(
    () => new Map(students.map((s) => [s.id, s])),
    [students]
  );
  const seatsByCode = useMemo(
    () => new Map(seats.map((s) => [s.seatCode, s])),
    [seats]
  );

  // Branch scope applies across both SummaryStrip and ledger rows
  const branchScopedAttendance = useMemo(() => {
    if (!currentBranchId || currentBranchId === "ALL") return attendance;
    return attendance.filter((r) => {
      const resolved = inferAttendanceBranchId(r, studentsById, seatsByCode);
      return !resolved || resolved === currentBranchId;
    });
  }, [attendance, currentBranchId, studentsById, seatsByCode]);

  const summary = useMemo(
    () => summarizeAttendanceLedger(branchScopedAttendance, todayIso),
    [branchScopedAttendance, todayIso]
  );

  // Records inside the selected date window (before event chip filtering) drive chip counts
  const periodScopedAttendance = useMemo(
    () =>
      branchScopedAttendance.filter((r) =>
        matchesAttendancePeriod(r.date, period, todayIso)
      ),
    [branchScopedAttendance, period, todayIso]
  );

  const chipCounts = useMemo(() => {
    let checkIn = 0;
    let checkOut = 0;
    let qrScan = 0;
    let overstay = 0;
    for (const r of periodScopedAttendance) {
      if (r.type === "CHECK_IN") checkIn += 1;
      else if (r.type === "CHECK_OUT") checkOut += 1;
      if (r.source === "QR_SCAN") qrScan += 1;
      if (isAttendanceOverstay(r)) overstay += 1;
    }
    return {
      all: periodScopedAttendance.length,
      checkIn,
      checkOut,
      qrScan,
      overstay,
    };
  }, [periodScopedAttendance]);

  const filteredRecords = useMemo(
    () =>
      filterAttendanceLedger({
        records: branchScopedAttendance,
        studentsById,
        seatsByCode,
        branchId: currentBranchId,
        period,
        eventFilter,
        searchQuery,
        referenceDateIso: todayIso,
      }),
    [
      branchScopedAttendance,
      studentsById,
      seatsByCode,
      currentBranchId,
      period,
      eventFilter,
      searchQuery,
      todayIso,
    ]
  );

  const sortedRecords = useMemo(
    () => sortAttendanceLedger(filteredRecords, sortKey),
    [filteredRecords, sortKey]
  );

  const slicedRecords = useMemo(
    () => sortedRecords.slice(0, visibleLimit),
    [sortedRecords, visibleLimit]
  );

  const hasActiveFilters =
    Boolean(searchQuery.trim()) || eventFilter !== "ALL" || period !== "ALL";

  const clearFilters = () => {
    setSearchQuery("");
    setEventFilter("ALL");
    setPeriod("ALL");
    setVisibleLimit(PAGE_SIZE);
  };

  const selectedPresentation = selectedRecord
    ? getAttendanceEventPresentation(selectedRecord)
    : null;
  const selectedDuration = selectedRecord
    ? formatLedgerDuration(selectedRecord)
    : null;

  const isChronologicalSort = sortKey === "newest" || sortKey === "oldest";

  return (
    <div className="space-y-4 lg:space-y-5">
      <SummaryStrip
        mainLabel="Attendance logs"
        mainValue={summary.totalLogs}
        secondary={[
          { label: "today", value: summary.todayTotal },
          { label: "check-ins", value: summary.todayCheckIns },
          {
            label: "overstays",
            value: summary.overstaysLogged,
            tone: summary.overstaysLogged > 0 ? "bad" : "default",
          },
        ]}
        desktopItems={[
          { label: "Total Logs", value: summary.totalLogs },
          { label: "Today Check-ins", value: summary.todayCheckIns },
          { label: "Today Check-outs", value: summary.todayCheckOuts },
          {
            label: "Overstays Logged",
            value: summary.overstaysLogged,
            tone: summary.overstaysLogged > 0 ? "bad" : "default",
          },
        ]}
        breakdownTitle="Attendance Ledger Summary"
        breakdownRows={[
          { label: "Total Recorded Events", value: summary.totalLogs },
          { label: "Today Check-ins", value: summary.todayCheckIns },
          { label: "Today Check-outs", value: summary.todayCheckOuts },
          { label: "QR Scan Punches", value: summary.qrScans },
          {
            label: "Overstay Flags",
            value: summary.overstaysLogged,
            tone: summary.overstaysLogged > 0 ? "bad" : "default",
          },
        ]}
      />

      <ControlsRow<AttendanceLedgerEventFilter, AttendanceLedgerSortKey>
        searchQuery={searchQuery}
        onSearchChange={(next) => {
          setSearchQuery(next);
          setVisibleLimit(PAGE_SIZE);
        }}
        searchPlaceholder="Search student, seat, shift..."
        filterAriaLabel="Filter attendance ledger events"
        filterValue={eventFilter}
        onFilterChange={(next) => {
          setEventFilter((prev) =>
            next === "ALL" ? "ALL" : prev === next ? "ALL" : next
          );
          setVisibleLimit(PAGE_SIZE);
        }}
        chips={[
          { value: "ALL", label: "All", count: chipCounts.all },
          { value: "CHECK_IN", label: "Check-in", count: chipCounts.checkIn },
          { value: "CHECK_OUT", label: "Check-out", count: chipCounts.checkOut },
          { value: "QR_SCAN", label: "QR Scan", count: chipCounts.qrScan },
          {
            value: "OVERSTAY",
            label: "Overstay",
            count: chipCounts.overstay,
            dotTone: chipCounts.overstay > 0 ? "red" : undefined,
          },
        ]}
        extraControl={
          <SelectDropdown
            variant="compact"
            menuAlign="right"
            aria-label="Filter attendance date range"
            value={period}
            options={PERIOD_OPTIONS}
            onChange={(e) => {
              setPeriod(e.target.value as AttendanceLedgerPeriod);
              setVisibleLimit(PAGE_SIZE);
            }}
          />
        }
        resultCount={sortedRecords.length}
        resultNoun={sortedRecords.length === 1 ? "log" : "logs"}
        sortValue={sortKey}
        defaultSortValue={defaultKey}
        onSortChange={(nextKey) => {
          setSortKey(nextKey);
          setVisibleLimit(PAGE_SIZE);
        }}
        onSortReset={resetSort}
        sortOptions={[
          { key: "newest", label: "Newest first" },
          { key: "oldest", label: "Oldest first" },
          { key: "name_asc", label: "Student (A-Z)" },
          { key: "seat_number", label: "Seat number" },
        ]}
      />

      {isHydrating ? (
        <div
          data-testid="ledger-loading-skeleton"
          aria-busy="true"
          className="py-2 space-y-3 animate-pulse"
        >
          <div className="h-5 w-44 bg-sunken rounded-tag" />
          <div className="h-14 w-full bg-sunken rounded-control" />
          <div className="h-14 w-full bg-sunken rounded-control" />
          <div className="h-14 w-full bg-sunken rounded-control" />
        </div>
      ) : (
        <Section variant="list">
          {/* Mobile & Tablet Chronological Ledger Rows */}
          <div className="lg:hidden">
            {sortedRecords.length === 0 ? (
              <EmptyState
                icon={History}
                title={
                  branchScopedAttendance.length === 0
                    ? "No attendance history yet"
                    : "No logs match the selected filters"
                }
                description={
                  branchScopedAttendance.length === 0
                    ? "Every manual and QR check-in or check-out is recorded permanently in this ledger."
                    : "Try clearing your search, event chip, or date range filter."
                }
                primaryAction={
                  hasActiveFilters
                    ? {
                        label: "Clear filters",
                        variant: "secondary",
                        onClick: clearFilters,
                      }
                    : onSwitchToInside
                    ? {
                        label: "Go to Inside Now",
                        variant: "secondary",
                        onClick: onSwitchToInside,
                      }
                    : undefined
                }
                examplePreview={
                  !hasActiveFilters && branchScopedAttendance.length === 0
                    ? {
                        title: "Aarav Mehta — Seat S-012",
                        subtitle: "Morning Shift, Checked out after 3h 20m",
                        badgeLabel: "Check-out",
                        badgeVariant: "neutral",
                      }
                    : undefined
                }
              />
            ) : (
              (() => {
                let prevGroup = "";
                return (
                  <>
                    {slicedRecords.map((record) => {
                      const groupLabel = isChronologicalSort
                        ? formatDayGroupLabel(record.date, todayIso)
                        : "";
                      const isNewGroup =
                        Boolean(groupLabel) && groupLabel !== prevGroup;
                      if (groupLabel) prevGroup = groupLabel;

                      const presentation =
                        getAttendanceEventPresentation(record);
                      const durationLabel = formatLedgerDuration(record);
                      const shortDateLabel = formatShortDate(
                        record.date,
                        todayIso
                      );

                      return (
                        <React.Fragment key={record.id}>
                          {isNewGroup && (
                            <div className="sticky top-[var(--sticky-day-top)] lg:top-0 z-[5] transition-[top] duration-200 ease-out bg-page px-4 py-1.5 text-overline font-semibold uppercase tracking-[0.06em] text-fg-3 border-y border-line first:border-t-0">
                              {groupLabel}
                            </div>
                          )}
                          <RecordRow
                            showDivider={!isNewGroup}
                            title={record.studentName}
                            status={{
                              tone: presentation.rowTone,
                              label: presentation.rowStatusLabel,
                            }}
                            context={[
                              record.seatCode || "FLEX",
                              record.shiftName || "General",
                              shortDateLabel,
                              presentation.sourceLabel,
                            ]}
                            keyMetric={durationLabel ?? record.timestamp}
                            keyTone={
                              isAttendanceOverstay(record) ? "bad" : "default"
                            }
                            subNote={durationLabel ? record.timestamp : undefined}
                            onPress={() => setSelectedRecord(record)}
                            pressAriaLabel={`Inspect attendance log for ${record.studentName}`}
                          />
                        </React.Fragment>
                      );
                    })}
                    {sortedRecords.length > visibleLimit && (
                      <div className="p-3 text-center border-t border-line">
                        <Button
                          type="button"
                          variant="link"
                          size="md"
                          onClick={() => setVisibleLimit((n) => n + PAGE_SIZE)}
                        >
                          Load more ({sortedRecords.length - visibleLimit}{" "}
                          remaining)
                        </Button>
                      </div>
                    )}
                  </>
                );
              })()
            )}
          </div>

          {/* Desktop Ledger Table */}
          <div className="hidden lg:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="h-10 bg-page sticky top-0 z-20 text-overline font-semibold text-fg-3 uppercase tracking-[0.06em] border-b border-line">
                  <th className="py-2 px-4">Student</th>
                  <th className="py-2 px-4">Date &amp; Time</th>
                  <th className="py-2 px-4">Seat</th>
                  <th className="py-2 px-4">Shift</th>
                  <th className="py-2 px-4">Event</th>
                  <th className="py-2 px-4">Source</th>
                  <th className="py-2 px-4 text-right">Duration</th>
                </tr>
              </thead>
              <tbody>
                {sortedRecords.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-0">
                      <EmptyState
                        icon={History}
                        title={
                          branchScopedAttendance.length === 0
                            ? "No attendance history yet"
                            : "No logs match the selected filters"
                        }
                        description={
                          branchScopedAttendance.length === 0
                            ? "Every manual and QR check-in or check-out is recorded permanently in this ledger."
                            : "Try clearing your search, event chip, or date range filter."
                        }
                        primaryAction={
                          hasActiveFilters
                            ? {
                                label: "Clear filters",
                                variant: "secondary",
                                onClick: clearFilters,
                              }
                            : canExportCsv
                            ? {
                                label: "Export Attendance CSV",
                                variant: "secondary",
                                icon: Download,
                                onClick: onExportCsv,
                              }
                            : undefined
                        }
                      />
                    </td>
                  </tr>
                ) : (
                  slicedRecords.map((record) => {
                    const presentation = getAttendanceEventPresentation(record);
                    const durationLabel = formatLedgerDuration(record);
                    return (
                      <tr
                        key={record.id}
                        tabIndex={0}
                        onClick={() => setSelectedRecord(record)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setSelectedRecord(record);
                          }
                        }}
                        className="h-[52px] border-b border-line last:border-b-0 hover:bg-surface-hover transition-colors cursor-pointer focus-visible:outline-none focus-visible:bg-surface-hover"
                      >
                        <td className="py-2 px-4">
                          <EntityCell
                            title={record.studentName}
                            subtitle={maskPhone(record.studentPhone)}
                          />
                        </td>
                        <td className="py-2 px-4 text-secondary">
                          <div className="flex items-center gap-1.5 font-medium text-fg tabular-nums whitespace-nowrap">
                            <Clock
                              className="w-3.5 h-3.5 text-fg-3 shrink-0"
                              strokeWidth={1.75}
                            />
                            <span>{record.timestamp}</span>
                          </div>
                          <p className="text-caption text-fg-3 tabular-nums mt-0.5">
                            {formatShortDate(record.date, todayIso)}
                          </p>
                        </td>
                        <td className="py-2 px-4">
                          <SeatPill seatCode={record.seatCode || "FLEX"} />
                        </td>
                        <td className="py-2 px-4 text-fg-2 font-medium">
                          {record.shiftName || "General"}
                        </td>
                        <td className="py-2 px-4">
                          <Badge variant={presentation.badgeVariant} dot>
                            <span className="tabular-nums">
                              {presentation.label}
                            </span>
                          </Badge>
                        </td>
                        <td className="py-2 px-4">
                          <Badge variant="neutral">
                            {presentation.sourceLabel}
                          </Badge>
                        </td>
                        <td className="py-2 px-4 text-right tabular-nums">
                          {durationLabel ? (
                            <span className="font-semibold text-fg">
                              {durationLabel}
                            </span>
                          ) : (
                            <span className="text-fg-3">
                              {record.type === "CHECK_IN" ? "Entered" : "Logged"}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
            {sortedRecords.length > visibleLimit && (
              <div className="p-3 text-center border-t border-line">
                <Button
                  type="button"
                  variant="link"
                  size="md"
                  onClick={() => setVisibleLimit((n) => n + PAGE_SIZE)}
                >
                  Load more ({sortedRecords.length - visibleLimit} remaining)
                </Button>
              </div>
            )}
          </div>
        </Section>
      )}

      {/* Attendance Ledger Entry Inspection Sheet */}
      <MobileDetailSheet
        isOpen={Boolean(selectedRecord)}
        onClose={() => setSelectedRecord(null)}
        title={selectedRecord?.studentName || "Attendance Log"}
        subtitle={
          selectedRecord && selectedPresentation
            ? `${selectedPresentation.label} recorded ${formatShortDate(
                selectedRecord.date,
                todayIso
              )} at ${selectedRecord.timestamp}`
            : undefined
        }
        fields={
          selectedRecord && selectedPresentation
            ? [
                { label: "Event", value: selectedPresentation.label },
                {
                  label: "Seat",
                  value: selectedRecord.seatCode || "FLEX",
                  mono: true,
                },
                {
                  label: "Shift",
                  value: selectedRecord.shiftName || "General",
                },
                {
                  label: "Date",
                  value: formatShortDate(selectedRecord.date, todayIso),
                },
                { label: "Time", value: selectedRecord.timestamp },
                ...(selectedDuration
                  ? [{ label: "Session Duration", value: selectedDuration }]
                  : []),
                {
                  label: "Source",
                  value:
                    selectedRecord.source === "QR_SCAN"
                      ? "QR Scan"
                      : "Desk Punch",
                },
                {
                  label: "Phone",
                  value: maskPhone(selectedRecord.studentPhone),
                },
                {
                  label: "Log ID",
                  value: selectedRecord.id,
                  mono: true,
                },
              ]
            : []
        }
        primaryAction={
          selectedRecord
            ? {
                label: "Open student profile",
                tone: "primary",
                onClick: () => {
                  const targetStudentId = selectedRecord.studentId;
                  setSelectedRecord(null);
                  router.push(`/students/${targetStudentId}`);
                },
              }
            : null
        }
      />
    </div>
  );
}
