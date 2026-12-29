import crypto from "crypto";
import type {
  ActiveMembership,
  NotificationLog,
  PauseRecord,
  Student,
  StudentRequest,
  StudentRequestComment,
  StudentRequestStatus,
  StudentRequestType,
  StudySpaceDatabase,
} from "@/types";
import { validateSeatShiftAvailability } from "./shift-collision";
import { computeProRataPlanChange } from "./membership-metrics";
import { getStudentAppSettings, getTenantExtensionMeta, setTenantExtensionMeta } from "./tenant-meta";
import { buildNotificationLogEntry } from "../providers/messaging";
import { paiseToRupees, rupeesToPaise } from "../money";

export const STUDENT_REQUEST_LABELS: Record<StudentRequestType, string> = {
  PAUSE_PASS: "Pause Pass",
  RESUME_EARLY: "Resume Early",
  SEAT_CHANGE: "Change Seat",
  SHIFT_CHANGE: "Change Shift",
  RENEW: "Renew Pass",
  LOCKER: "Locker Request",
  UPDATE_DETAILS: "Update Profile Details",
  ATTENDANCE_CORRECTION: "Attendance Correction",
  REFUND: "Refund / Deposit Return",
  COMPLAINT: "Complaint / Feedback",
  LEAVE_LIBRARY: "Leave Library",
};

export function createStudentRequestInDb(params: {
  db: StudySpaceDatabase;
  tenantId: string;
  student: Student;
  type: StudentRequestType;
  title?: string;
  payload: Record<string, unknown>;
}): { ok: boolean; statusCode: number; error?: string; request?: StudentRequest } {
  const { db, tenantId, student, type, payload } = params;
  const nowIso = new Date().toISOString();
  const m = student.activeMembership;
  const settings = getStudentAppSettings(db, tenantId);

  // Feature-gate checks per library settings & student override
  const effectiveFeatures = {
    ...settings.features,
    ...(student.studentAppFeaturesOverride || {}),
  };

  if (type === "PAUSE_PASS" && !effectiveFeatures.pausePass) {
    return { ok: false, statusCode: 403, error: "Pass pauses are disabled by your library." };
  }
  if (type === "SEAT_CHANGE" && !effectiveFeatures.seatChange) {
    return { ok: false, statusCode: 403, error: "Seat changes are disabled by your library." };
  }
  if (type === "SHIFT_CHANGE" && !effectiveFeatures.shiftChange) {
    return { ok: false, statusCode: 403, error: "Shift changes are disabled by your library." };
  }
  if (type === "LOCKER" && !effectiveFeatures.lockerRequests) {
    return { ok: false, statusCode: 403, error: "Locker requests are disabled by your library." };
  }

  // Domain validation per request type
  let generatedTitle = params.title?.trim() || STUDENT_REQUEST_LABELS[type];
  const cleanPayload = { ...payload };

  if (type === "PAUSE_PASS") {
    if (!m) {
      return { ok: false, statusCode: 400, error: "No active pass available to pause." };
    }
    const fromDate = String(payload.fromDate || "").trim();
    const toDate = String(payload.toDate || "").trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fromDate) || !/^\d{4}-\d{2}-\d{2}$/.test(toDate) || toDate < fromDate) {
      return {
        ok: false,
        statusCode: 400,
        error: "Valid pause start and end dates (YYYY-MM-DD) are required.",
      };
    }
    const requestedDays =
      Math.round((Date.parse(`${toDate}T00:00:00Z`) - Date.parse(`${fromDate}T00:00:00Z`)) / 86_400_000) + 1;

    const plan = db.plans.find((p) => p.id === m.planId);
    const maxPause = plan?.maxPauseDays ?? 30;
    const usedPauseDays = (db.pauseRecords || [])
      .filter((pr) => pr.studentId === student.id && pr.membershipId === m.id)
      .reduce((acc, pr) => {
        const start = Date.parse(`${pr.pauseStartDate}T00:00:00Z`);
        const end = Date.parse(`${(pr.actualResumeDate || pr.expectedResumeDate) || pr.pauseStartDate}T00:00:00Z`);
        const days = Number.isFinite(start) && Number.isFinite(end) ? Math.max(1, Math.round((end - start) / 86_400_000) + 1) : 1;
        return acc + days;
      }, 0);
    const remainingPause = Math.max(0, maxPause - usedPauseDays);
    if (requestedDays > remainingPause) {
      return {
        ok: false,
        statusCode: 400,
        error: `Requested ${requestedDays} day(s) exceeds remaining pause allowance (${remainingPause} day(s)).`,
      };
    }

    const overlapsPause = (db.pauseRecords || []).some(
      (pr) =>
        pr.studentId === student.id &&
        pr.status === "ACTIVE" &&
        fromDate <= pr.expectedResumeDate &&
        toDate >= pr.pauseStartDate
    );
    if (overlapsPause) {
      return {
        ok: false,
        statusCode: 400,
        error: "Pause dates overlap an already active pause window.",
      };
    }

    cleanPayload.requestedDays = requestedDays;
    cleanPayload.remainingAfter = remainingPause - requestedDays;
    generatedTitle = `Pause pass (${fromDate} to ${toDate}, ${requestedDays}d)`;
  }

  if (type === "RESUME_EARLY") {
    if (!m || (m.status !== "PAUSED" && m.status !== "FROZEN")) {
      return {
        ok: false,
        statusCode: 400,
        error: "Early resume can only be requested while a pass is paused.",
      };
    }
    const newDate = String(payload.resumeDate || new Date().toISOString().slice(0, 10)).trim();
    generatedTitle = `Resume paused pass on ${newDate}`;
  }

  if (type === "SEAT_CHANGE") {
    if (!m) {
      return { ok: false, statusCode: 400, error: "An active membership is required to change seats." };
    }
    const preferredSeatId = typeof payload.preferredSeatId === "string" ? payload.preferredSeatId : "";
    const joinWaitlist = Boolean(payload.waitlist);
    if (preferredSeatId) {
      const targetSeat = db.seats.find((s) => s.id === preferredSeatId && (s.tenantId || "tenant-apex") === tenantId);
      if (!targetSeat) {
        return { ok: false, statusCode: 404, error: "Requested seat not found." };
      }
      const plan = db.plans.find((p) => p.id === m.planId);
      if (plan?.seatType && targetSeat.type !== plan.seatType) {
        return {
          ok: false,
          statusCode: 400,
          error: `Seat ${targetSeat.seatCode} is ${targetSeat.type}, incompatible with ${plan.name}.`,
        };
      }
      const activeMemberships = db.students
        .filter((s) => s.id !== student.id && (s.tenantId || "tenant-apex") === tenantId && s.activeMembership)
        .map((s) => s.activeMembership!);
      const collision = validateSeatShiftAvailability(
        targetSeat.id,
        m.shiftId,
        m.startDate,
        m.endDate,
        activeMemberships,
        { seats: db.seats, shifts: db.shifts, excludeStudentId: student.id, excludeMembershipId: m.id }
      );
      if (!collision.available && !joinWaitlist) {
        return {
          ok: false,
          statusCode: 409,
          error: collision.conflictReason || `Seat ${targetSeat.seatCode} is not available for your shift.`,
        };
      }
      cleanPayload.preferredSeatCode = targetSeat.seatCode;
      generatedTitle = `Seat change to ${targetSeat.seatCode}`;
    } else if (joinWaitlist) {
      generatedTitle = `Seat change waitlist (${payload.preferredArea || "Any zone"})`;
    }
  }

  if (type === "SHIFT_CHANGE") {
    if (!m) {
      return { ok: false, statusCode: 400, error: "An active membership is required to change shifts." };
    }
    const newShiftId = String(payload.newShiftId || "").trim();
    const newShift = db.shifts.find(
      (sh) => (sh.tenantId || "tenant-apex") === tenantId && (sh.id === newShiftId || sh.code === newShiftId)
    );
    if (!newShift) {
      return { ok: false, statusCode: 404, error: "Target shift not found." };
    }
    const targetPlan = db.plans.find(
      (p) => (p.tenantId || "tenant-apex") === tenantId && p.isActive !== false && p.shiftId === newShift.id
    );
    const proRata = targetPlan
      ? computeProRataPlanChange({
          currentFeePaise: m.feePaise ?? rupeesToPaise(m.fee || 0),
          currentPaidPaise: m.paidAmountPaise ?? rupeesToPaise(m.paidAmount || 0),
          currentStartDate: m.startDate,
          currentEndDate: m.endDate,
          newPlanPricePaise: targetPlan.basePricePaise ?? rupeesToPaise(targetPlan.basePrice),
          asOfDate: String(payload.fromDate || new Date().toISOString().slice(0, 10)),
        })
      : null;

    cleanPayload.newShiftId = newShift.id;
    cleanPayload.newShiftName = newShift.name;
    if (proRata) {
      cleanPayload.priceDifferencePaise = proRata.newBalanceDuePaise;
      cleanPayload.netAdjustmentPaise = proRata.netAdjustmentPaise;
    }
    generatedTitle = `Shift change to ${newShift.name}`;
  }

  if (type === "ATTENDANCE_CORRECTION") {
    const corrDate = String(payload.date || "").trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(corrDate)) {
      return { ok: false, statusCode: 400, error: "Valid attendance date (YYYY-MM-DD) is required." };
    }
    generatedTitle = `Attendance correction (${corrDate})`;
  }

  if (type === "COMPLAINT") {
    const subject = String(payload.text || payload.subject || payload.message || "").trim();
    if (subject.length < 3) {
      return { ok: false, statusCode: 400, error: "Describe your issue or feedback first." };
    }
    const isAnonymous = Boolean(payload.anonymous);
    const ticketId = `tkt-${Date.now()}-${crypto.randomUUID().slice(0, 5)}`;
    setTenantExtensionMeta(db, tenantId, (prev) => ({
      ...prev,
      helpdeskTickets: [
        {
          id: ticketId,
          studentId: isAnonymous ? undefined : student.id,
          studentName: isAnonymous ? "Anonymous Member" : student.fullName,
          category: String(payload.category || "FACILITY"),
          subject,
          status: "OPEN",
          createdAt: nowIso,
        },
        ...(prev.helpdeskTickets || []),
      ],
    }));
    cleanPayload.linkedTicketId = ticketId;
    generatedTitle = isAnonymous ? "Anonymous Helpdesk Feedback" : `Helpdesk: ${subject.slice(0, 48)}`;
  }

  const reqId = `sreq-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`;
  const reqRecord: StudentRequest = {
    id: reqId,
    tenantId,
    branchId: student.branchId,
    studentId: student.id,
    studentCode: student.studentCode,
    studentName: payload.anonymous ? "Anonymous Member" : student.fullName,
    type,
    status: "SENT",
    title: generatedTitle,
    payload: cleanPayload,
    comments: [],
    linkedTicketId: typeof cleanPayload.linkedTicketId === "string" ? cleanPayload.linkedTicketId : undefined,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  db.studentRequests = [reqRecord, ...(db.studentRequests || [])].slice(0, 800);
  return { ok: true, statusCode: 201, request: reqRecord };
}

export function transitionStudentRequestInDb(params: {
  db: StudySpaceDatabase;
  tenantId: string;
  requestId: string;
  actorId: string;
  actorName: string;
  actorType: "STUDENT" | "STAFF";
  action: "MARK_SEEN" | "APPROVE" | "DECLINE" | "MARK_DONE" | "WITHDRAW" | "COMMENT";
  reason?: string;
  commentText?: string;
}): { ok: boolean; statusCode: number; error?: string; request?: StudentRequest } {
  const { db, tenantId, requestId, actorId, actorName, actorType, action } = params;
  const idx = (db.studentRequests || []).findIndex(
    (r) => r.id === requestId && r.tenantId === tenantId
  );
  if (idx === -1) {
    return { ok: false, statusCode: 404, error: "Request not found." };
  }

  const req = db.studentRequests![idx];
  const nowIso = new Date().toISOString();

  if (action === "COMMENT") {
    const text = (params.commentText || "").trim();
    if (!text) {
      return { ok: false, statusCode: 400, error: "Comment cannot be empty." };
    }
    const comment: StudentRequestComment = {
      id: `sreqc-${Date.now()}-${crypto.randomUUID().slice(0, 5)}`,
      requestId: req.id,
      authorType: actorType,
      authorId: actorId,
      authorName: actorName,
      text,
      createdAt: nowIso,
    };
    const updated: StudentRequest = {
      ...req,
      comments: [...(req.comments || []), comment],
      updatedAt: nowIso,
    };
    db.studentRequests![idx] = updated;
    return { ok: true, statusCode: 200, request: updated };
  }

  if (action === "WITHDRAW") {
    if (actorType !== "STUDENT" || (req.status !== "SENT" && req.status !== "SEEN")) {
      return {
        ok: false,
        statusCode: 400,
        error: "Requests can only be withdrawn while Sent or Seen.",
      };
    }
    const updated: StudentRequest = {
      ...req,
      status: "WITHDRAWN",
      decidedAt: nowIso,
      reason: params.reason || "Withdrawn by student",
      updatedAt: nowIso,
    };
    db.studentRequests![idx] = updated;
    return { ok: true, statusCode: 200, request: updated };
  }

  if (actorType !== "STAFF") {
    return { ok: false, statusCode: 403, error: "Staff permission required to update status." };
  }

  if (req.status === "WITHDRAWN") {
    return { ok: false, statusCode: 400, error: "Student already withdrew this request." };
  }

  let nextStatus: StudentRequestStatus = req.status;
  if (action === "MARK_SEEN") nextStatus = req.status === "SENT" ? "SEEN" : req.status;
  if (action === "APPROVE") nextStatus = "APPROVED";
  if (action === "DECLINE") {
    if (!params.reason?.trim()) {
      return { ok: false, statusCode: 400, error: "Add a short reason when declining a request." };
    }
    nextStatus = "DECLINED";
  }
  if (action === "MARK_DONE") nextStatus = "DONE";

  // Execute domain mutations when APPROVED
  const studentIdx = db.students.findIndex((s) => s.id === req.studentId && (s.tenantId || "tenant-apex") === tenantId);
  if (action === "APPROVE" && studentIdx !== -1) {
    const stu = db.students[studentIdx];
    const m = stu.activeMembership;

    if (req.type === "PAUSE_PASS" && m) {
      const fromDate = String(req.payload.fromDate || nowIso.slice(0, 10));
      const toDate = String(req.payload.toDate || fromDate);
      const remainingDays = Math.max(
        1,
        Math.round((Date.parse(`${m.endDate}T00:00:00Z`) - Date.parse(`${fromDate}T00:00:00Z`)) / 86_400_000)
      );
      const pauseRecord: PauseRecord = {
        id: `pause-${Date.now()}-${crypto.randomUUID().slice(0, 5)}`,
        tenantId,
        studentId: stu.id,
        membershipId: m.id,
        pauseStartDate: fromDate,
        expectedResumeDate: toDate,
        remainingDaysAtPause: remainingDays,
        reason: String(req.payload.reason || "Student request approved"),
        approvedBy: actorName,
        status: "ACTIVE",
        createdAt: nowIso,
      };
      db.pauseRecords = [pauseRecord, ...(db.pauseRecords || [])];
      db.students[studentIdx] = {
        ...stu,
        status: "FROZEN",
        activeMembership: { ...m, status: "PAUSED" },
      };
    } else if (req.type === "SEAT_CHANGE" && m && typeof req.payload.preferredSeatId === "string") {
      const targetSeatId = req.payload.preferredSeatId;
      const targetSeat = db.seats.find((s) => s.id === targetSeatId);
      if (targetSeat) {
        const oldSeat = db.seats.find((s) => s.id === m.seatId);
        if (oldSeat && oldSeat.currentStudentId === stu.id) {
          oldSeat.status = "AVAILABLE";
          oldSeat.currentStudentId = undefined;
          oldSeat.currentStudentName = undefined;
          oldSeat.currentStudentPhone = undefined;
        }
        if (targetSeat.type !== "ROTATIONAL") {
          targetSeat.status = "OCCUPIED";
          targetSeat.currentStudentId = stu.id;
          targetSeat.currentStudentName = stu.fullName;
          targetSeat.currentStudentPhone = stu.phone;
        }
        db.students[studentIdx] = {
          ...stu,
          activeMembership: { ...m, seatId: targetSeat.id, seatCode: targetSeat.seatCode },
        };
      }
    } else if (req.type === "ATTENDANCE_CORRECTION") {
      const corrDate = String(req.payload.date || nowIso.slice(0, 10));
      const timeLabel = String(req.payload.inTime || "09:00 AM");
      db.attendance = [
        {
          id: `att-corr-${Date.now()}-${crypto.randomUUID().slice(0, 5)}`,
          tenantId,
          studentId: stu.id,
          studentName: stu.fullName,
          studentPhone: stu.phone,
          seatCode: m?.seatCode || "DESK",
          shiftId: m?.shiftId || "",
          shiftName: m?.shiftName || "",
          type: "CHECK_IN",
          timestamp: timeLabel,
          date: corrDate,
          source: "MANUAL",
        },
        ...(db.attendance || []),
      ];
      db.attendances = db.attendance;
    }
  }

  const updated: StudentRequest = {
    ...req,
    status: nextStatus,
    ...(action !== "MARK_SEEN" ? { decidedBy: actorId, decidedByName: actorName, decidedAt: nowIso } : {}),
    ...(params.reason ? { reason: params.reason } : {}),
    updatedAt: nowIso,
  };
  db.studentRequests![idx] = updated;

  // Record in-app notification for student on every visible status transition (ST-R03)
  if (studentIdx !== -1 && action !== "MARK_SEEN") {
    const stu = db.students[studentIdx];
    const log: NotificationLog = buildNotificationLogEntry({
      tenantId,
      studentId: stu.id,
      phone: stu.phone,
      event: "REQUEST_STATUS_CHANGE",
      channel: "IN_APP",
      locale: stu.preferredLocale || "en",
      template: "REQUEST_STATUS",
      title: `${STUDENT_REQUEST_LABELS[req.type]}: ${nextStatus}`,
      body:
        nextStatus === "DECLINED" && params.reason
          ? `${req.title} was declined: ${params.reason}`
          : `${req.title} is now ${nextStatus.toLowerCase()}.`,
      status: "DELIVERED",
      isServiceEvent: true,
    });
    db.notificationLogs = [log, ...(db.notificationLogs || [])];
  }

  return { ok: true, statusCode: 200, request: updated };
}
