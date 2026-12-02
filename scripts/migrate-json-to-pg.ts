import fs from "node:fs/promises";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import type { StudySpaceDatabase } from "@/types";
import { rupeesToPaise } from "@/lib/money";

export interface MigrationChecksum {
  tenants: number;
  users: number;
  seats: number;
  shifts: number;
  plans: number;
  students: number;
  payments: number;
  expenses: number;
  dailyClosings: number;
  auditLogs: number;
  totalCollectedPaise: number;
}

export function computeMigrationChecksum(
  db: StudySpaceDatabase
): MigrationChecksum {
  const payments = db.payments ?? [];
  const totalCollectedPaise = payments.reduce((sum, p) => {
    const paise =
      typeof p.amountPaise === "number" ? p.amountPaise : rupeesToPaise(p.amount);
    return sum + paise;
  }, 0);

  return {
    tenants: (db.tenants ?? []).length || 1,
    users: (db.users ?? []).length,
    seats: (db.seats ?? []).length,
    shifts: (db.shifts ?? []).length,
    plans: (db.plans ?? []).length,
    students: (db.students ?? []).length,
    payments: payments.length,
    expenses: (db.expenses ?? []).length,
    dailyClosings: (db.dailyClosings ?? []).length,
    auditLogs: (db.auditLogs ?? []).length,
    totalCollectedPaise,
  };
}

export async function runMigration(
  jsonPath = path.join(process.cwd(), "data", "studyspace-db.json")
) {
  const raw = await fs.readFile(jsonPath, "utf8");
  const db = JSON.parse(raw) as StudySpaceDatabase;
  const sourceChecksum = computeMigrationChecksum(db);

  const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
  const prisma = new PrismaClient({ adapter });
  try {
    const tenants =
      db.tenants && db.tenants.length > 0
        ? db.tenants
        : [
            {
              id: "tenant-apex",
              name: "Apex Study Library",
              slug: "apex-study-library",
              address: "",
              phone: "",
              receiptPrefix: "APX",
              activeSubscription: true,
            },
          ];

    for (const t of tenants) {
      await prisma.tenant.upsert({
        where: { id: t.id },
        update: { name: t.name, receiptPrefix: t.receiptPrefix || "APX" },
        create: {
          id: t.id,
          name: t.name,
          slug: ("slug" in t && typeof t.slug === "string" ? t.slug : t.id),
          address: t.address || "",
          phone: t.phone || "",
          receiptPrefix: t.receiptPrefix || "APX",
          activeSubscription: true,
        },
      });
    }

    for (const u of db.users ?? []) {
      await prisma.user.upsert({
        where: { id: u.id },
        update: { name: u.fullName },
        create: {
          id: u.id,
          tenantId: u.tenantId || "tenant-apex",
          email: u.email,
          name: u.fullName,
          passwordHash: u.passwordHash || "",
          role:
            u.role === "OWNER"
              ? "LIBRARY_OWNER"
              : u.role === "RECEPTIONIST"
                ? "FRONT_DESK_OPERATOR"
                : u.role,
          isActive: u.status !== "INACTIVE",
        },
      });
    }

    const [tenantCount, userCount] = await Promise.all([
      prisma.tenant.count(),
      prisma.user.count(),
    ]);

    return {
      sourceChecksum,
      targetCounts: { tenants: tenantCount, users: userCount },
    };
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  runMigration()
    .then((res) => {
      console.log("Migration completed:", JSON.stringify(res, null, 2));
      process.exit(0);
    })
    .catch((err) => {
      console.error("Migration failed:", err);
      process.exit(1);
    });
}
