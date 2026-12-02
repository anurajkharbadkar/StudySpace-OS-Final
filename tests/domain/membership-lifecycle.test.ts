import { describe, it, expect } from "vitest";
import {
  evaluateMembershipLifecycle,
  computeRenewalPeriod,
} from "@/lib/domain/membership-lifecycle";

describe("Sprint 5: 8-State Membership Lifecycle & Grace Rules (BR-01 to BR-06)", () => {
  it("evaluates ENQUIRY, PENDING, FROZEN, EXITED, and BLOCKED states", () => {
    expect(
      evaluateMembershipLifecycle({ endDate: "2026-12-31", referenceDate: "2026-12-01", isEnquiry: true }).state
    ).toBe("ENQUIRY");
    expect(
      evaluateMembershipLifecycle({ endDate: "2026-12-31", referenceDate: "2026-12-01", isPendingPayment: true }).state
    ).toBe("PENDING");
    expect(
      evaluateMembershipLifecycle({ endDate: "2026-12-31", referenceDate: "2026-12-01", isPaused: true }).state
    ).toBe("FROZEN");
    expect(
      evaluateMembershipLifecycle({ endDate: "2026-12-31", referenceDate: "2026-12-01", isExited: true }).state
    ).toBe("EXITED");

    const blocked = evaluateMembershipLifecycle({
      endDate: "2026-12-31",
      referenceDate: "2026-12-01",
      isBlocked: true,
    });
    expect(blocked.state).toBe("BLOCKED");
    expect(blocked.allowCheckIn).toBe(false);
    expect(blocked.shouldReleaseSeat).toBe(true);
  });

  it("transitions ACTIVE -> EXPIRING (7d) -> GRACE (3d, check-in allowed) -> EXPIRED (seat released)", () => {
    const active = evaluateMembershipLifecycle({
      endDate: "2026-12-20",
      referenceDate: "2026-12-01",
    });
    expect(active.state).toBe("ACTIVE");
    expect(active.allowCheckIn).toBe(true);

    const expiring = evaluateMembershipLifecycle({
      endDate: "2026-12-05",
      referenceDate: "2026-12-01",
    });
    expect(expiring.state).toBe("EXPIRING");
    expect(expiring.allowCheckIn).toBe(true);
    expect(expiring.daysUntilExpiry).toBe(4);

    // 2 days past expiry, within 3-day grace window -> GRACE, check-in allowed with warning
    const grace = evaluateMembershipLifecycle({
      endDate: "2026-11-29",
      referenceDate: "2026-12-01",
    });
    expect(grace.state).toBe("GRACE");
    expect(grace.allowCheckIn).toBe(true);
    expect(grace.shouldReleaseSeat).toBe(false);
    expect(grace.graceDaysRemaining).toBe(1);
    expect(grace.warningMessage).toContain("grace period");

    // 4 days past expiry -> EXPIRED, check-in denied, seat released
    const expired = evaluateMembershipLifecycle({
      endDate: "2026-11-27",
      referenceDate: "2026-12-01",
    });
    expect(expired.state).toBe("EXPIRED");
    expect(expired.allowCheckIn).toBe(false);
    expect(expired.shouldReleaseSeat).toBe(true);
  });

  it("computes renewal start date from day after current expiry (BR-05) vs payment date for late rejoin (BR-06)", () => {
    const onTimeRenewal = computeRenewalPeriod("2026-12-10", "2026-12-05", 30);
    expect(onTimeRenewal.isLateRejoin).toBe(false);
    expect(onTimeRenewal.startDate).toBe("2026-12-11");
    expect(onTimeRenewal.endDate).toBe("2027-01-10");

    const lateRejoin = computeRenewalPeriod("2026-11-20", "2026-12-01", 30);
    expect(lateRejoin.isLateRejoin).toBe(true);
    expect(lateRejoin.startDate).toBe("2026-12-01");
    expect(lateRejoin.endDate).toBe("2026-12-31");
  });
});
