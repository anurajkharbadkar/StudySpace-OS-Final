import { getDatabase } from "@/lib/db";
import { createTenantPrismaClient } from "@/lib/db/prisma-tenant";

export type PersistenceDriver = "postgresql" | "json-repository";

export function isPostgresConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim());
}

export function getPersistenceDriver(): PersistenceDriver {
  return isPostgresConfigured() ? "postgresql" : "json-repository";
}

/**
 * Runtime repository adapter:
 * - Uses `createTenantPrismaClient(tenantId)` when `DATABASE_URL` is configured.
 * - Falls back to tenant-filtered JSON repository (`data/studyspace-db.json`) otherwise.
 */
export async function getTenantRuntimeAdapter(tenantId: string) {
  if (!tenantId || !tenantId.trim()) {
    throw new Error("getTenantRuntimeAdapter requires a non-empty tenantId");
  }

  if (isPostgresConfigured()) {
    const prismaTenant = createTenantPrismaClient(tenantId);
    return {
      driver: "postgresql" as const,
      prisma: prismaTenant,
      async getSummaryCounts() {
        const [seatsCount, studentsCount, paymentsCount] = await Promise.all([
          prismaTenant.seat.count(),
          prismaTenant.student.count(),
          prismaTenant.payment.count(),
        ]);
        return { seatsCount, studentsCount, paymentsCount };
      },
    };
  }

  const db = await getDatabase();
  return {
    driver: "json-repository" as const,
    prisma: null,
    async getSummaryCounts() {
      return {
        seatsCount: db.seats.filter((s) => !s.tenantId || s.tenantId === tenantId)
          .length,
        studentsCount: db.students.filter(
          (s) => !s.tenantId || s.tenantId === tenantId
        ).length,
        paymentsCount: db.payments.filter(
          (p) => !p.tenantId || p.tenantId === tenantId
        ).length,
      };
    },
  };
}
