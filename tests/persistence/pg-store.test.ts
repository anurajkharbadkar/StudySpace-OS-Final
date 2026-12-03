import { describe, it, expect } from "vitest";
import { createCleanProductionDatabase } from "@/lib/db";
import { verifyPassword } from "@/lib/auth/session";

describe("createCleanProductionDatabase", () => {
  it("contains zero mock tenants, seats, students, or payments and seeds only PLATFORM_ADMIN", () => {
    const db = createCleanProductionDatabase();

    expect(db.tenants).toHaveLength(0);
    expect(db.seats).toHaveLength(0);
    expect(db.students).toHaveLength(0);
    expect(db.payments).toHaveLength(0);
    expect(db.expenses).toHaveLength(0);
    expect(db.lockers).toHaveLength(0);

    expect(db.users).toHaveLength(1);
    const admin = db.users![0];
    expect(admin.role).toBe("PLATFORM_ADMIN");
    expect(admin.email).toBe("admin@studyspaceos.com");
    expect(admin.passwordHash).toBeDefined();
    expect(verifyPassword("studyspace123", admin.passwordHash!)).toBe(true);
  });
});
