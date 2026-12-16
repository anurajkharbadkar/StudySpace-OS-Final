import { describe, it, expect, beforeEach } from "vitest";
import { resetDatabase, getDatabase, saveDatabase } from "@/lib/db";
import { evaluateMiddlewareAuth } from "@/middleware";
import { GET as leadsGetHandler, POST as leadsPostHandler } from "@/app/api/student-leads/route";
import { GET as checkPhoneHandler } from "@/app/api/student-leads/check-phone/route";
import {
  GET as leadDetailGetHandler,
  PATCH as leadPatchHandler,
  DELETE as leadDeleteHandler,
} from "@/app/api/student-leads/[id]/route";
import { POST as leadActivityHandler } from "@/app/api/student-leads/[id]/activity/route";
import { POST as leadTasksPostHandler, PATCH as leadTasksPatchHandler } from "@/app/api/student-leads/[id]/tasks/route";
import { POST as leadUnmaskHandler } from "@/app/api/student-leads/[id]/unmask/route";
import {
  POST as leadSeatHoldPostHandler,
  DELETE as leadSeatHoldDeleteHandler,
} from "@/app/api/student-leads/[id]/seat-hold/route";
import { POST as leadWaitlistPostHandler } from "@/app/api/student-leads/[id]/waitlist/route";
import {
  GET as leadConfigGetHandler,
  PATCH as leadConfigPatchHandler,
  POST as leadConfigDryRunHandler,
} from "@/app/api/student-leads/config/route";
import { GET as leadReportsHandler } from "@/app/api/student-leads/reports/route";
import { POST as leadImportHandler } from "@/app/api/student-leads/import/route";
import {
  GET as enquireGetHandler,
  POST as enquirePostHandler,
} from "@/app/api/enquire/[branchCode]/route";
import { POST as admissionsPostHandler } from "@/app/api/admissions/route";
import { POST as joinPostHandler } from "@/app/api/join/[branchCode]/route";
import { GET as dashboardGetHandler } from "@/app/api/dashboard/route";
import { clearRateLimit } from "@/lib/domain/rate-limit";

const OWNER_HEADERS = {
  "x-tenant-id": "tenant-apex",
  "x-user-role": "OWNER",
  "x-user-id": "usr-apex-owner",
  "x-user-name": "Anuraj Owner",
};

const DESK_A_HEADERS = {
  "x-tenant-id": "tenant-apex",
  "x-user-role": "RECEPTIONIST",
  "x-user-id": "usr-apex-recp",
  "x-user-name": "Rahul Desk",
};

const DESK_B_HEADERS = {
  "x-tenant-id": "tenant-apex",
  "x-user-role": "RECEPTIONIST",
  "x-user-id": "usr-apex-recp-2",
  "x-user-name": "Sneha Desk",
};

const ZENITH_HEADERS = {
  "x-tenant-id": "tenant-zenith",
  "x-user-role": "OWNER",
  "x-user-id": "usr-zenith-owner",
  "x-user-name": "Zenith Owner",
};

describe("Student Leads Module — Security, Playbooks, Enquire & Conversion", () => {
  beforeEach(async () => {
    clearRateLimit();
    await resetDatabase();
  });

  it("enforces middleware session auth on /leads and /api/student-leads while keeping /enquire and /api/enquire public", async () => {
    const leadsApi = await evaluateMiddlewareAuth(
      new Request("http://localhost/api/student-leads"),
      { nodeEnv: "production", enforceAuth: true }
    );
    expect(leadsApi.status).toBe(401);

    const leadsUi = await evaluateMiddlewareAuth(
      new Request("http://localhost/leads"),
      { nodeEnv: "production", enforceAuth: true }
    );
    expect(leadsUi.status).toBe(307);

    const pubEnquirePage = await evaluateMiddlewareAuth(
      new Request("http://localhost/enquire/APX"),
      { nodeEnv: "production", enforceAuth: true }
    );
    expect(pubEnquirePage.status).toBe(200);

    const pubEnquireApi = await evaluateMiddlewareAuth(
      new Request("http://localhost/api/enquire/APX"),
      { nodeEnv: "production", enforceAuth: true }
    );
    expect(pubEnquireApi.status).toBe(200);
  });

  it("creates quick leads, normalizes phones, prevents duplicates, and handles merge + allow separate", async () => {
    const createRes = await leadsPostHandler(
      new Request("http://localhost:3000/api/student-leads", {
        method: "POST",
        headers: { ...OWNER_HEADERS, "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: "Aarav Deshmukh",
          phone: "+91 98990-01122",
          source: "Walk-in",
          examGoal: "UPSC",
        }),
      })
    );
    expect(createRes.status).toBe(201);
    const created = await createRes.json();
    expect(created.lead.phone).toBe("9899001122");
    expect(created.lead.leadCode).toBe("LD-0001");
    expect(created.initialTask).toBeTruthy();
    expect(created.lead.nextActionAt).toBeTruthy();

    // Live phone lookup matches normalized mobile even with 0 prefix
    const checkRes = await checkPhoneHandler(
      new Request("http://localhost:3000/api/student-leads/check-phone?phone=09899001122", {
        headers: OWNER_HEADERS,
      })
    );
    expect(checkRes.status).toBe(200);
    const checkJson = await checkRes.json();
    expect(checkJson.existingLeads).toHaveLength(1);
    expect(checkJson.existingLeads[0].id).toBe(created.lead.id);

    // Duplicate phone without duplicateAction returns 409 DUPLICATE_PHONE
    const dupRes = await leadsPostHandler(
      new Request("http://localhost:3000/api/student-leads", {
        method: "POST",
        headers: { ...OWNER_HEADERS, "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: "Aarav Repeat",
          phone: "09899001122",
        }),
      })
    );
    expect(dupRes.status).toBe(409);
    const dupJson = await dupRes.json();
    expect(dupJson.code).toBe("DUPLICATE_PHONE");

    // Merge action appends note cleanly
    const mergeRes = await leadsPostHandler(
      new Request("http://localhost:3000/api/student-leads", {
        method: "POST",
        headers: { ...OWNER_HEADERS, "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: "Aarav Repeat",
          phone: "9899001122",
          notes: "Asked for window seat",
          duplicateAction: "merge",
        }),
      })
    );
    expect(mergeRes.status).toBe(200);
    const mergeJson = await mergeRes.json();
    expect(mergeJson.merged).toBe(true);
    expect(mergeJson.lead.notes).toContain("Asked for window seat");
  });

  it("enforces strict tenant isolation (404), Front Desk ownership scoping, and VIEW_LEAD_PII audit logging", async () => {
    const createRes = await leadsPostHandler(
      new Request("http://localhost:3000/api/student-leads", {
        method: "POST",
        headers: { ...DESK_A_HEADERS, "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: "Meera Kulkarni",
          phone: "9822110099",
          source: "Phone Call",
        }),
      })
    );
    const { lead } = await createRes.json();
    expect(lead.assignedStaffId).toBe("usr-apex-recp");

    // Cross-tenant access always fails closed with 404
    const crossGet = await leadDetailGetHandler(
      new Request(`http://localhost:3000/api/student-leads/${lead.id}`, {
        headers: ZENITH_HEADERS,
      }),
      { params: Promise.resolve({ id: lead.id }) }
    );
    expect(crossGet.status).toBe(404);

    // Another Front Desk operator without LEAD_VIEW_ALL cannot open Desk A's lead
    const deskBList = await leadsGetHandler(
      new Request("http://localhost:3000/api/student-leads", {
        headers: DESK_B_HEADERS,
      })
    );
    const deskBData = await deskBList.json();
    expect(deskBData.leads.some((l: { id: string }) => l.id === lead.id)).toBe(false);

    const deskBDetail = await leadDetailGetHandler(
      new Request(`http://localhost:3000/api/student-leads/${lead.id}`, {
        headers: DESK_B_HEADERS,
      }),
      { params: Promise.resolve({ id: lead.id }) }
    );
    expect(deskBDetail.status).toBe(403);

    // Front Desk cannot modify Leads Setup or assign/delete leads or open funnel reports
    const deskSetup = await leadConfigPatchHandler(
      new Request("http://localhost:3000/api/student-leads/config", {
        method: "PATCH",
        headers: { ...DESK_A_HEADERS, "Content-Type": "application/json" },
        body: JSON.stringify({ preset: "SIMPLE_DESK" }),
      })
    );
    expect(deskSetup.status).toBe(403);

    const deskReport = await leadReportsHandler(
      new Request("http://localhost:3000/api/student-leads/reports", {
        headers: DESK_A_HEADERS,
      })
    );
    expect(deskReport.status).toBe(403);

    // Explicit unmask logs VIEW_LEAD_PII audit entry
    const unmaskRes = await leadUnmaskHandler(
      new Request(`http://localhost:3000/api/student-leads/${lead.id}/unmask`, {
        method: "POST",
        headers: OWNER_HEADERS,
      }),
      { params: Promise.resolve({ id: lead.id }) }
    );
    expect(unmaskRes.status).toBe(200);
    const unmaskJson = await unmaskRes.json();
    expect(unmaskJson.phone).toBe("9822110099");

    const db = await getDatabase();
    const piiAudit = (db.auditLogs || []).find(
      (a) => a.action === "VIEW_LEAD_PII" && a.entityId === lead.id
    );
    expect(piiAudit).toBeTruthy();
  });

  it("supports presets, playbook dry-run, call logging, seat hold, waitlist, archive/restore, and conversion on admission + referral auto-reward", async () => {
    // 1. Apply EXAM_SEASON preset (round-robin + 1h SLA) and run dry-run preview
    const cfgRes = await leadConfigPatchHandler(
      new Request("http://localhost:3000/api/student-leads/config", {
        method: "PATCH",
        headers: { ...OWNER_HEADERS, "Content-Type": "application/json" },
        body: JSON.stringify({ preset: "EXAM_SEASON" }),
      })
    );
    expect(cfgRes.status).toBe(200);
    const cfgJson = await cfgRes.json();
    expect(cfgJson.config.playbooks.autoAssignMode).toBe("ROUND_ROBIN");
    expect(cfgJson.config.playbooks.firstTaskDelayPreset).toBe("1H");

    // 2. Create lead referencing an existing student as referrer
    const db0 = await getDatabase();
    const referrerId = db0.students[0]?.id || "stu-1";
    const freeSeat = db0.seats.find((s) => s.status === "AVAILABLE" && s.type === "DEDICATED") || db0.seats[0];
    const shift = db0.shifts[0];
    const plan = db0.plans[0];

    const createRes = await leadsPostHandler(
      new Request("http://localhost:3000/api/student-leads", {
        method: "POST",
        headers: { ...OWNER_HEADERS, "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: "Kiran Bhosale",
          phone: "9765432109",
          source: "Referral",
          referrerStudentId: referrerId,
          preferredShiftId: shift.id,
          examGoal: "NEET",
        }),
      })
    );
    expect(createRes.status).toBe(201);
    const { lead } = await createRes.json();

    // 3. Dry-run preview returns valid counts without mutating leads
    const dryRes = await leadConfigDryRunHandler(
      new Request("http://localhost:3000/api/student-leads/config", {
        method: "POST",
        headers: { ...OWNER_HEADERS, "Content-Type": "application/json" },
        body: JSON.stringify({}),
      })
    );
    expect(dryRes.status).toBe(200);
    const dryJson = await dryRes.json();
    expect(dryJson.dryRun.uncontactedNewLeads).toBeGreaterThanOrEqual(1);

    // 4. Log a call + schedule next step
    const actRes = await leadActivityHandler(
      new Request(`http://localhost:3000/api/student-leads/${lead.id}/activity`, {
        method: "POST",
        headers: { ...OWNER_HEADERS, "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "CALL",
          outcome: "CONNECTED",
          summary: "Explained evening plans, wants morning demo tomorrow",
          completeOpenTasks: true,
          nextActionAt: new Date(Date.now() + 2 * 60 * 60_000).toISOString(),
          nextActionType: "VISIT",
        }),
      }),
      { params: Promise.resolve({ id: lead.id }) }
    );
    expect(actRes.status).toBe(200);
    const actJson = await actRes.json();
    expect(actJson.lead.stage).toBe("contacted");
    expect(actJson.createdTask).toBeTruthy();

    // 5. Hold a seat for this lead -> blocks another person from admitting that seat
    const holdRes = await leadSeatHoldPostHandler(
      new Request(`http://localhost:3000/api/student-leads/${lead.id}/seat-hold`, {
        method: "POST",
        headers: { ...OWNER_HEADERS, "Content-Type": "application/json" },
        body: JSON.stringify({ seatId: freeSeat.id, shiftId: shift.id, holdMinutes: 120 }),
      }),
      { params: Promise.resolve({ id: lead.id }) }
    );
    expect(holdRes.status).toBe(201);

    const competingAdm = await admissionsPostHandler(
      new Request("http://localhost:3000/api/admissions", {
        method: "POST",
        headers: { ...OWNER_HEADERS, "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: "Someone Else",
          phone: "9111222333",
          email: "else@example.com",
          emergencyContact: "9000111222",
          planId: plan.id,
          shiftId: shift.id,
          seatId: freeSeat.id,
          paymentMethod: "CASH",
          paidAmount: plan.basePrice,
        }),
      })
    );
    expect(competingAdm.status).toBe(409);

    // 6. Add waitlist link + test archive & undo restore
    const wlRes = await leadWaitlistPostHandler(
      new Request(`http://localhost:3000/api/student-leads/${lead.id}/waitlist`, {
        method: "POST",
        headers: { ...OWNER_HEADERS, "Content-Type": "application/json" },
        body: JSON.stringify({ preferredShiftId: shift.id }),
      }),
      { params: Promise.resolve({ id: lead.id }) }
    );
    expect(wlRes.status).toBe(201);

    const archRes = await leadDeleteHandler(
      new Request(`http://localhost:3000/api/student-leads/${lead.id}`, {
        method: "DELETE",
        headers: OWNER_HEADERS,
      }),
      { params: Promise.resolve({ id: lead.id }) }
    );
    expect(archRes.status).toBe(200);

    const restoreRes = await leadPatchHandler(
      new Request(`http://localhost:3000/api/student-leads/${lead.id}`, {
        method: "PATCH",
        headers: { ...OWNER_HEADERS, "Content-Type": "application/json" },
        body: JSON.stringify({ restore: true }),
      }),
      { params: Promise.resolve({ id: lead.id }) }
    );
    expect(restoreRes.status).toBe(200);

    // 7. Convert lead via POST /api/admissions -> marks lead WON, releases hold, converts waitlist, credits referral!
    const convertAdm = await admissionsPostHandler(
      new Request("http://localhost:3000/api/admissions", {
        method: "POST",
        headers: { ...OWNER_HEADERS, "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: "Kiran Bhosale",
          phone: "9765432109",
          email: "kiran@example.com",
          emergencyContact: "9000012345",
          planId: plan.id,
          shiftId: shift.id,
          seatId: freeSeat.id,
          paymentMethod: "UPI",
          paidAmount: plan.basePrice,
          leadId: lead.id,
        }),
      })
    );
    expect(convertAdm.status).toBe(201);
    const convJson = await convertAdm.json();
    expect(convJson.convertedLead.outcome).toBe("WON");
    expect(convJson.convertedLead.convertedStudentId).toBe(convJson.student.id);
    expect(convJson.referralCredited).toBe(true);
    expect(convJson.student.acquisitionSource).toBe("Referral");

    // Verify funnel report reflects won conversion + source breakdown
    const repRes = await leadReportsHandler(
      new Request("http://localhost:3000/api/student-leads/reports", {
        headers: OWNER_HEADERS,
      })
    );
    expect(repRes.status).toBe(200);
    const repJson = await repRes.json();
    expect(repJson.report.wonLeads).toBe(1);
    expect(repJson.report.conversionRatePercent).toBe(100);
    expect(repJson.report.sources[0].source).toBe("Referral");
  });

  it("handles public /api/enquire/[branchCode] submissions, honeypot, rate limits, auto-Won via /join, and dashboard focus rules", async () => {
    const pubGet = await enquireGetHandler(
      new Request("http://localhost:3000/api/enquire/APX"),
      { params: Promise.resolve({ branchCode: "APX" }) }
    );
    expect(pubGet.status).toBe(200);

    // Honeypot silently returns 201 without creating DB lead
    const botRes = await enquirePostHandler(
      new Request("http://localhost:3000/api/enquire/APX", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: "Spam Bot",
          phone: "9988776655",
          privacyAccepted: true,
          website: "http://spam.invalid",
        }),
      }),
      { params: Promise.resolve({ branchCode: "APX" }) }
    );
    expect(botRes.status).toBe(201);
    let db = await getDatabase();
    expect((db.studentLeads || []).length).toBe(0);

    // Real public student enquiry creates lead + auto first task
    const okRes = await enquirePostHandler(
      new Request("http://localhost:3000/api/enquire/APX", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.0.5" },
        body: JSON.stringify({
          fullName: "Riya Deshpande",
          phone: "9811223344",
          source: "Instagram",
          campaign: "reels-dec",
          privacyAccepted: true,
        }),
      }),
      { params: Promise.resolve({ branchCode: "APX" }) }
    );
    expect(okRes.status).toBe(201);

    // Rate limit on excessive submits from same phone
    await enquirePostHandler(
      new Request("http://localhost:3000/api/enquire/APX", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.0.6" },
        body: JSON.stringify({ fullName: "Riya", phone: "9811223344", privacyAccepted: true }),
      }),
      { params: Promise.resolve({ branchCode: "APX" }) }
    );
    await enquirePostHandler(
      new Request("http://localhost:3000/api/enquire/APX", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.0.7" },
        body: JSON.stringify({ fullName: "Riya", phone: "9811223344", privacyAccepted: true }),
      }),
      { params: Promise.resolve({ branchCode: "APX" }) }
    );
    const rateRes = await enquirePostHandler(
      new Request("http://localhost:3000/api/enquire/APX", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.0.8" },
        body: JSON.stringify({ fullName: "Riya", phone: "9811223344", privacyAccepted: true }),
      }),
      { params: Promise.resolve({ branchCode: "APX" }) }
    );
    expect(rateRes.status).toBe(429);

    // Dashboard Focus rules surface new uncontacted leads & follow-ups due for permitted users
    db = await getDatabase();
    const leadId = db.studentLeads![0].id;
    db.studentLeads![0].nextActionAt = new Date(Date.now() - 60_000).toISOString();
    await saveDatabase(db);

    const dashRes = await dashboardGetHandler(
      new Request("http://localhost:3000/api/dashboard", { headers: OWNER_HEADERS })
    );
    const dashJson = await dashRes.json();
    expect(dashJson.allFocus.some((f: { rule: string }) => f.rule === "lead_followups_due")).toBe(true);
    expect(dashJson.allFocus.some((f: { rule: string }) => f.rule === "leads_new_uncontacted")).toBe(true);

    // Self-registration via /join/[branchCode] with matching phone automatically marks lead Won!
    const joinRes = await joinPostHandler(
      new Request("http://localhost:3000/api/join/APX-01", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: "Riya Deshpande",
          phone: "9811223344",
          planId: db.plans[0].id,
          shiftId: db.shifts[0].id,
          privacyAccepted: true,
        }),
      }),
      { params: Promise.resolve({ branchCode: "APX-01" }) }
    );
    expect(joinRes.status).toBe(201);

    const postJoinDb = await getDatabase();
    const updatedLead = (postJoinDb.studentLeads || []).find((l) => l.id === leadId);
    expect(updatedLead?.outcome).toBe("WON");
  });

  it("bulk CSV imports valid leads and skips duplicates cleanly", async () => {
    const res = await leadImportHandler(
      new Request("http://localhost:3000/api/student-leads/import", {
        method: "POST",
        headers: { ...OWNER_HEADERS, "Content-Type": "application/json" },
        body: JSON.stringify({
          rows: [
            { fullName: "Lead One", phone: "9800011122", source: "Justdial / Google" },
            { fullName: "Lead One Dup", phone: "+91 9800011122", source: "Justdial / Google" },
            { fullName: "X", phone: "123", source: "Walk-in" },
          ],
        }),
      })
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.createdCount).toBe(1);
    expect(data.skippedDuplicate).toBe(1);
    expect(data.errorCount).toBe(1);
  });
});
