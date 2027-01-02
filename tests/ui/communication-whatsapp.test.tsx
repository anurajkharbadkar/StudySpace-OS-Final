import React from "react";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { getDatabase, resetDatabase, saveDatabase } from "@/lib/db";
import { GET as commGetHandler, PUT as commPutHandler } from "@/app/api/communication/route";
import { POST as commSendHandler } from "@/app/api/communication/send/route";
import { POST as webhookPostHandler } from "@/app/api/whatsapp/webhook/route";
import { signMetaWebhookPayload } from "@/lib/providers/messaging";
import {
  interpolateCommunicationTemplate,
  pickDefaultTemplateIdForStudent,
  DEFAULT_COMMUNICATION_TEMPLATES,
} from "@/lib/domain/communication";
import { WhatsAppQuickPopover } from "@/components/communication/WhatsAppQuickPopover";
import { WhatsAppWorkspace } from "@/components/communication/WhatsAppWorkspace";
import { LocaleToggle } from "@/components/communication/LocaleToggle";
import type { Student } from "@/types";

const mockShowToast = vi.fn();

const sampleStudentWithDues: Student = {
  id: "stu-comm-1",
  tenantId: "tenant-apex",
  branchId: "branch-main",
  studentCode: "APX-101",
  fullName: "Aarav Sharma",
  phone: "9876500111",
  email: "aarav@example.com",
  preferredLocale: "en",
  status: "ACTIVE",
  joinDate: "2026-11-01",
  activeMembership: {
    id: "mem-comm-1",
    planId: "plan-1",
    planName: "Monthly Full Day",
    shiftId: "shift-1",
    shiftName: "Morning Shift",
    seatId: "seat-1",
    seatCode: "S-012",
    startDate: "2026-12-01",
    endDate: "2027-01-05",
    fee: 1500,
    feePaise: 150000,
    paidAmount: 1000,
    paidAmountPaise: 100000,
    balanceDue: 500,
    balanceDuePaise: 50000,
    status: "ACTIVE",
  },
};

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/whatsapp",
}));

vi.mock("@/context/TopbarActionsContext", () => ({
  useRegisterMobileActions: vi.fn(),
}));

vi.mock("@/context/StudySpaceContext", () => ({
  useStudySpace: () => ({
    sessionUser: {
      id: "usr-owner-1",
      fullName: "Owner",
      tenantId: "tenant-apex",
      role: "OWNER",
      canonicalRole: "LIBRARY_OWNER",
      defaultBranchId: "branch-main",
      branchAccessMode: "ALL",
      permissionOverrides: {},
      effectivePermissions: ["SETTINGS_MODIFY", "STUDENT_BROADCAST", "PAYMENT_COLLECT"],
      authenticatedByCookie: true,
    },
    isAuthReady: true,
    branches: [
      { id: "branch-main", tenantId: "tenant-apex", name: "Main Branch", isActive: true, isDefault: true },
    ],
    currentBranchId: "ALL",
    students: [sampleStudentWithDues],
    showToast: mockShowToast,
  }),
}));

function buildOwnerHeaders() {
  return {
    "Content-Type": "application/json",
    "x-studyspace-user": "usr-owner-1",
    "x-studyspace-role": "OWNER",
    "x-studyspace-tenant": "tenant-apex",
  };
}

describe("Communication & WhatsApp Module", () => {
  beforeEach(() => {
    resetDatabase();
    mockShowToast.mockReset();
  });

  it("interpolates member variables and picks smartest default template", () => {
    const picked = pickDefaultTemplateIdForStudent(
      sampleStudentWithDues,
      DEFAULT_COMMUNICATION_TEMPLATES,
      "2027-01-02"
    );
    expect(picked).toBe("tpl-dues-reminder");

    const rendered = interpolateCommunicationTemplate(
      "Hi {{memberName}}, Seat {{seatCode}} due {{dueAmount}}",
      {
        memberName: "Aarav",
        seatCode: "S-012",
        dueAmount: "₹500.00",
      }
    );
    expect(rendered).toBe("Hi Aarav, Seat S-012 due ₹500.00");
  });

  it("supports custom template CRUD, automation persistence, and wa.me logging via API", async () => {
    const db = await getDatabase();
    if (!db.students.some((s) => s.id === "stu-comm-1")) {
      db.students.push(sampleStudentWithDues);
      await saveDatabase(db);
    }

    const putTplRes = await commPutHandler(
      new Request("http://localhost:3000/api/communication", {
        method: "PUT",
        headers: buildOwnerHeaders(),
        body: JSON.stringify({
          action: "SAVE_TEMPLATE",
          template: {
            name: "Exam Quiet Notice",
            category: "NOTICES",
            bodies: {
              en: "Hello {{memberName}}, maintain silence in {{libraryName}}.",
              hi: "नमस्ते {{memberName}}, शांति बनाए रखें।",
              mr: "नमस्कार {{memberName}}, शांतता राखा.",
            },
          },
        }),
      })
    );
    expect(putTplRes.status).toBe(200);
    const putTplJson = (await putTplRes.json()) as {
      success: boolean;
      template: { id: string; name: string };
    };
    expect(putTplJson.success).toBe(true);
    expect(putTplJson.template.name).toBe("Exam Quiet Notice");

    const putAutoRes = await commPutHandler(
      new Request("http://localhost:3000/api/communication", {
        method: "PUT",
        headers: buildOwnerHeaders(),
        body: JSON.stringify({
          action: "SAVE_AUTOMATION",
          automation: {
            autoExpiryReminders: true,
            expiryLeadDays: [7, 3, 1],
            autoOverstayAlerts: true,
          },
          quietHours: {
            startHourIst: 22,
            endHourIst: 7,
            weeklyNonServiceCap: 3,
          },
        }),
      })
    );
    expect(putAutoRes.status).toBe(200);

    const getRes = await commGetHandler(
      new Request("http://localhost:3000/api/communication", {
        headers: buildOwnerHeaders(),
      })
    );
    const getJson = (await getRes.json()) as {
      success: boolean;
      templates: Array<{ name: string }>;
      automation: { autoOverstayAlerts: boolean; expiryLeadDays: number[] };
      quietHours: { startHourIst: number };
    };
    expect(getJson.success).toBe(true);
    expect(getJson.templates.some((t) => t.name === "Exam Quiet Notice")).toBe(true);
    expect(getJson.automation.autoOverstayAlerts).toBe(true);
    expect(getJson.automation.expiryLeadDays).toEqual([7, 3, 1]);
    expect(getJson.quietHours.startHourIst).toBe(22);

    const sendRes = await commSendHandler(
      new Request("http://localhost:3000/api/communication/send", {
        method: "POST",
        headers: buildOwnerHeaders(),
        body: JSON.stringify({
          studentIds: ["stu-comm-1"],
          channel: "WA_ME",
          templateId: putTplJson.template.id,
        }),
      })
    );
    expect(sendRes.status).toBe(200);
    const sendJson = (await sendRes.json()) as {
      success: boolean;
      sentCount: number;
      waUrl: string;
    };
    expect(sendJson.sentCount).toBe(1);
    expect(sendJson.waUrl).toContain("https://wa.me/919876500111");
  });

  it("opens inline template-picker popover on student row and opens wa.me", async () => {
    const openSpy = vi.spyOn(window, "open").mockImplementation(() => null);
    const fetchSpy = vi.spyOn(global, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ success: true, sentCount: 1 }), { status: 200 })
    );

    render(
      <WhatsAppQuickPopover
        student={sampleStudentWithDues}
        templates={DEFAULT_COMMUNICATION_TEMPLATES}
        libraryName="Apex Study Library"
        upiId="apex@upi"
      />
    );

    const trigger = screen.getByRole("button", { name: "WhatsApp Aarav Sharma" });
    fireEvent.click(trigger);

    const dialog = await waitFor(() =>
      screen.getByRole("dialog", { name: "Aarav Sharma" })
    );
    expect(dialog).toBeDefined();

    const preview = screen.getByLabelText("WhatsApp message preview") as HTMLTextAreaElement;
    expect(preview.value).toContain("₹500.00");

    // Switching template updates message text dynamically
    fireEvent.click(screen.getByRole("button", { name: "Shift Overstay Alert" }));
    expect(preview.value).toContain("exceeded its scheduled hours");

    fireEvent.click(screen.getByRole("button", { name: /Open WhatsApp/i }));
    await waitFor(() => {
      expect(openSpy).toHaveBeenCalledTimes(1);
    });
    expect(String(openSpy.mock.calls[0][0])).toContain("https://wa.me/919876500111");

    openSpy.mockRestore();
    fetchSpy.mockRestore();
  });

  it("renders WhatsAppWorkspace tabs cleanly with fetched data", async () => {
    const fetchSpy = vi.spyOn(global, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          libraryName: "Apex Study Library",
          upiId: "apex@upi",
          wifiDetails: "Apex5G",
          templates: DEFAULT_COMMUNICATION_TEMPLATES,
          automation: {
            autoExpiryReminders: true,
            expiryLeadDays: [3, 1],
            autoDuesReminders: false,
            autoReceiptOnPayment: true,
            autoOverstayAlerts: false,
            autoWelcomeOnApproval: true,
            guardianCcForMinors: true,
            smsFallbackOnOtpFailure: true,
          },
          quietHours: { startHourIst: 21, endHourIst: 7, weeklyNonServiceCap: 2, absentDaysTrigger: null },
          gateway: { provider: "META_CLOUD_API", whatsappConfigured: false, smsFallbackConfigured: false, webhookVerificationConfigured: false },
          hasWhatsAppPack: false,
          hasStudentAppAccess: true,
          creditWalletPaise: 50000,
          actionQueue: [
            {
              studentId: "stu-comm-1",
              studentCode: "APX-101",
              fullName: "Aarav Sharma",
              maskedPhone: "•••• 3210",
              hasPhone: true,
              seatCode: "S-012",
              shiftName: "Morning Shift",
              balanceDuePaise: 50000,
              reason: "DUES",
              suggestedTemplateId: "tpl-dues-reminder",
              optedOutService: false,
              preferredLocale: "en",
            },
          ],
          logs: [],
          optedOutStudents: [],
          sentLast7Days: 4,
          canManageConfig: true,
          canSendBroadcast: true,
        }),
        { status: 200 }
      )
    );

    render(<WhatsAppWorkspace />);

    // In wa.me mode (hasWhatsAppPack=false), Outreach Queue and Automations tabs are hidden
    await waitFor(() => {
      expect(screen.getByText("Dues Recovery Reminder")).toBeDefined();
    });
    expect(screen.queryByRole("tab", { name: /Outreach Queue/i })).toBeNull();
    expect(screen.queryByRole("tab", { name: /Automations/i })).toBeNull();

    fireEvent.click(screen.getByRole("tab", { name: /Delivery Logs/i }));
    expect(screen.getByText("No delivery logs yet")).toBeDefined();

    fetchSpy.mockRestore();
  });

  it("shows Outreach Queue tab by default when Cloud API mode is active", async () => {
    const fetchSpy = vi.spyOn(global, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          libraryName: "Apex Study Library",
          upiId: "apex@upi",
          wifiDetails: "Apex5G",
          templates: DEFAULT_COMMUNICATION_TEMPLATES,
          automation: {
            autoExpiryReminders: true,
            expiryLeadDays: [3, 1],
            autoDuesReminders: false,
            autoReceiptOnPayment: true,
            autoOverstayAlerts: false,
            autoWelcomeOnApproval: true,
            guardianCcForMinors: true,
            smsFallbackOnOtpFailure: true,
          },
          quietHours: { startHourIst: 21, endHourIst: 7, weeklyNonServiceCap: 2, absentDaysTrigger: null },
          gateway: { provider: "META_CLOUD_API", whatsappConfigured: true, smsFallbackConfigured: false, webhookVerificationConfigured: false },
          hasWhatsAppPack: true,
          hasStudentAppAccess: true,
          creditWalletPaise: 50000,
          actionQueue: [
            {
              studentId: "stu-comm-1",
              studentCode: "APX-101",
              fullName: "Aarav Sharma",
              maskedPhone: "•••• 3210",
              hasPhone: true,
              seatCode: "S-012",
              shiftName: "Morning Shift",
              balanceDuePaise: 50000,
              reason: "DUES",
              suggestedTemplateId: "tpl-dues-reminder",
              optedOutService: false,
              preferredLocale: "en",
            },
          ],
          logs: [],
          optedOutStudents: [],
          sentLast7Days: 4,
          canManageConfig: true,
          canSendBroadcast: true,
        }),
        { status: 200 }
      )
    );

    render(<WhatsAppWorkspace />);

    await waitFor(() => {
      expect(screen.getByRole("tab", { name: /Outreach Queue/i })).toBeDefined();
      expect(screen.getByText("Aarav Sharma")).toBeDefined();
    });

    fireEvent.click(screen.getByRole("tab", { name: /Automations/i }));
    expect(screen.getByText("Pass Expiring Reminders")).toBeDefined();

    fetchSpy.mockRestore();
  });

  it("tracks Meta READ timestamps and processes START re-opt-in in webhook", async () => {
    const db = await getDatabase();
    if (!db.students.some((s) => s.id === "stu-comm-1")) {
      db.students.push(sampleStudentWithDues);
    }
    db.notificationLogs = [
      {
        id: "nlog-webhook-test",
        tenantId: "tenant-apex",
        studentId: "stu-comm-1",
        recipientPhoneMasked: "******3210",
        event: "PAYMENT_RECEIPT",
        channel: "WHATSAPP",
        locale: "en",
        template: "PAYMENT_RECEIPT",
        title: "Receipt",
        body: "Payment received",
        status: "SENT",
        providerId: "wamid.test.123",
        sentAt: new Date().toISOString(),
      },
    ];
    await saveDatabase(db);

    const prevSecret = process.env.META_APP_SECRET;
    process.env.META_APP_SECRET = "test-webhook-secret-key";
    try {
      const payload = JSON.stringify({
        object: "whatsapp_business_account",
        entry: [
          {
            changes: [
              {
                value: {
                  statuses: [{ id: "wamid.test.123", status: "read" }],
                  messages: [
                    { from: "919876500111", type: "text", text: { body: "START" } },
                  ],
                },
              },
            ],
          },
        ],
      });
      const sig = signMetaWebhookPayload({
        rawBody: payload,
        appSecret: process.env.META_APP_SECRET,
      });
      const res = await webhookPostHandler(
        new Request("http://localhost:3000/api/whatsapp/webhook", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-hub-signature-256": sig,
          },
          body: payload,
        })
      );
      expect(res.status).toBe(200);
      const json = (await res.json()) as {
        updatedStatuses: number;
        optInsProcessed: number;
      };
      expect(json.updatedStatuses).toBe(1);
      expect(json.optInsProcessed).toBe(1);

      const updatedDb = await getDatabase();
      const updatedLog = updatedDb.notificationLogs?.find(
        (l) => l.id === "nlog-webhook-test"
      );
      expect(updatedLog?.status).toBe("DELIVERED");
      expect(updatedLog?.readAt).toBeTruthy();
    } finally {
      if (prevSecret === undefined) delete process.env.META_APP_SECRET;
      else process.env.META_APP_SECRET = prevSecret;
    }
  });

  it("renders LocaleToggle as single cycle button on mobile and segmented pill on desktop", () => {
    const onChange = vi.fn();
    render(<LocaleToggle value="en" onChange={onChange} ariaLabel="Language selector" />);

    const mobileBtn = screen.getByRole("button", {
      name: /Language selector: English\. Switch to Hindi/i,
    });
    fireEvent.click(mobileBtn);
    expect(onChange).toHaveBeenCalledWith("hi");

    const desktopMr = screen.getByRole("button", { name: "mr" });
    fireEvent.click(desktopMr);
    expect(onChange).toHaveBeenCalledWith("mr");
  });
});
