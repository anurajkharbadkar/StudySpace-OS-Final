import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import React from "react";
import { ThemeProvider } from "@/context/ThemeContext";
import { LanguageProvider } from "@/context/LanguageContext";
import { StudySpaceProvider } from "@/context/StudySpaceContext";
import { TopbarActionsProvider } from "@/context/TopbarActionsContext";
import Sidebar from "@/components/layout/Sidebar";
import HelpdeskPage from "@/app/helpdesk/page";
import LeadsPage from "@/app/leads/page";
import { EnquireBranchClient } from "@/components/public/EnquireBranchClient";

const pushMock = vi.fn();
const routerMock = { push: pushMock, replace: vi.fn(), back: vi.fn() };
const searchParamsMock = new URLSearchParams();
const paramsMock = { branchCode: "APX", id: "sl-1" };

vi.mock("next/navigation", () => ({
  useRouter: () => routerMock,
  usePathname: () => "/leads",
  useSearchParams: () => searchParamsMock,
  useParams: () => paramsMock,
}));

function Wrapper({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <StudySpaceProvider>
          <TopbarActionsProvider>{children}</TopbarActionsProvider>
        </StudySpaceProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
}

describe("Leads & Helpdesk Separation + UI Flows", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    pushMock.mockReset();
    localStorage.clear();
  });

  it("renders Leads and Helpdesk as completely separate Sidebar nav links", () => {
    vi.spyOn(global, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ success: true, leads: [], summary: { dueNow: 2 } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );

    render(
      <Wrapper>
        <Sidebar />
      </Wrapper>
    );

    const enquiriesLink = screen.getByRole("link", { name: /^Enquiries$/i });
    const helpdeskLink = screen.getByRole("link", { name: /^Helpdesk$/i });
    expect(enquiriesLink.getAttribute("href")).toBe("/leads");
    expect(helpdeskLink.getAttribute("href")).toBe("/helpdesk");
    expect(screen.queryByRole("link", { name: /Helpdesk & Leads/i })).toBeNull();
  });

  it("keeps HelpdeskPage strictly for member/facility support tickets without calling /api/leads", async () => {
    const fetchSpy = vi.spyOn(global, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ success: true, tickets: [] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );

    render(
      <Wrapper>
        <HelpdeskPage />
      </Wrapper>
    );

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith("/api/helpdesk", { cache: "no-store" });
    });

    const urls = fetchSpy.mock.calls.map((c) => String(c[0]));
    expect(urls.some((u) => u.includes("/api/leads"))).toBe(false);
    expect(screen.queryByRole("button", { name: /Enquiries/i })).toBeNull();
  });

  it("renders LeadsPage with All capsule + Due now chip and opens QuickAddLeadDrawer (<10s intake)", async () => {
    vi.spyOn(global, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/api/student-leads")) {
        return new Response(
          JSON.stringify({
            success: true,
            leads: [
              {
                id: "sl-demo-1",
                tenantId: "tenant-apex",
                leadCode: "LD-0001",
                fullName: "Rohan Sharma",
                phone: "9876543210",
                stage: "new",
                outcome: "OPEN",
                source: "Walk-in",
                priority: "HOT",
                score: 80,
                nextActionAt: new Date(Date.now() - 3600_000).toISOString(),
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              },
            ],
            summary: {
              total: 1,
              open: 1,
              dueNow: 1,
              overdue: 1,
              newCount: 1,
              goingCold: 0,
              visitsToday: 0,
              wonThisMonth: 0,
              lostThisMonth: 0,
              conversionRatePercent: 0,
            },
            staffOptions: [{ id: "usr-apex-owner", fullName: "Anuraj Owner" }],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(JSON.stringify({ success: true }), { status: 200 });
    });

    render(
      <Wrapper>
        <LeadsPage />
      </Wrapper>
    );

    await waitFor(() => {
      expect(screen.getAllByText("Rohan Sharma").length).toBeGreaterThan(0);
    });

    expect(screen.getByRole("button", { name: /^All/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Due now/i })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Add Enquiry/i }));
    await waitFor(() => {
      expect(screen.getByLabelText(/Full Name/i)).toBeTruthy();
      expect(screen.getByLabelText(/Mobile Number/i)).toBeTruthy();
    });
  });

  it("renders public /enquire/[branchCode] with EN/HI/MR toggle and submits form", async () => {
    const fetchSpy = vi.spyOn(global, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (init?.method === "POST") {
        return new Response(
          JSON.stringify({
            success: true,
            leadCode: "LD-0099",
            branch: { name: "Main Branch", phone: "9876543210", mapUrl: "", address: "FC Road" },
          }),
          { status: 201, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.includes("/api/enquire/APX")) {
        return new Response(
          JSON.stringify({
            success: true,
            libraryName: "Apex Study Library",
            branch: {
              id: "br-apx",
              name: "Main Branch",
              code: "APX",
              address: "FC Road",
              phone: "9876543210",
              mapUrl: "",
              openingHours: "6 AM - 11 PM",
            },
            shifts: [
              { id: "sh-1", name: "Morning", startTime: "6 AM", endTime: "2 PM" },
              { id: "sh-2", name: "Full Day Pass", startTime: "6 AM", endTime: "11 PM" },
            ],
            categories: ["UPSC", "NEET"],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(JSON.stringify({ success: true }), { status: 200 });
    });

    render(<EnquireBranchClient branchCodeOrSlug="APX" />);

    await waitFor(() => {
      expect(screen.getByText("Apex Study Library")).toBeTruthy();
    });

    // Switch language to Hindi (हिन्दी)
    fireEvent.click(screen.getByRole("button", { name: /हिन्दी/i }));
    expect(screen.getByText(/पूरा नाम/i)).toBeTruthy();
    expect(screen.getByRole("button", { name: /सुबह/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /पूरा दिन पास/i })).toBeTruthy();

    // Switch language to Marathi (मराठी)
    fireEvent.click(screen.getByRole("button", { name: /मराठी/i }));
    expect(screen.getByText(/पूर्ण नाव/i)).toBeTruthy();
    expect(screen.getByRole("button", { name: /पूर्ण दिवस पास/i })).toBeTruthy();

    fireEvent.change(screen.getByPlaceholderText(/उदा\. अनन्या पाटील/i), {
      target: { value: "Pratiksha Kulkarni" },
    });
    fireEvent.change(screen.getByPlaceholderText(/98765 43210/i), {
      target: { value: "9876501234" },
    });
    fireEvent.click(screen.getByRole("button", { name: /चौकशी पाठवा/i }));

    await waitFor(() => {
      expect(screen.getByText("चौकशी नोंदवली आहे")).toBeTruthy();
    });
    expect(fetchSpy).toHaveBeenCalledWith(
      "/api/enquire/APX",
      expect.objectContaining({ method: "POST" })
    );
  });
});
