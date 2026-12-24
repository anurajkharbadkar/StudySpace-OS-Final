import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

export async function withPrismaRetry<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (
      /ConnectionClosed|ECONNRESET|ETIMEDOUT|terminating connection|Connection terminated|unexpectedly/i.test(
        msg
      )
    ) {
      return await fn();
    }
    throw err;
  }
}

export function getPrismaClient(): PrismaClient {
  if (!globalForPrisma.prisma) {
    const rawConnectionString = process.env.DATABASE_URL;
    if (rawConnectionString && rawConnectionString.trim()) {
      const isLocal =
        rawConnectionString.includes("localhost") ||
        rawConnectionString.includes("127.0.0.1");
      let connectionString = rawConnectionString.trim();
      const rawAuthMatch = connectionString.match(/^(postgresql:\/\/[^:]+:)(.+)@([^@]+)$/);
      if (rawAuthMatch && (rawAuthMatch[2].includes("@") || rawAuthMatch[2].includes("$"))) {
        connectionString =
          rawAuthMatch[1] +
          rawAuthMatch[2].replace(/@/g, "%40").replace(/\$/g, "%24") +
          "@" +
          rawAuthMatch[3];
      }
      if (!isLocal) {
        try {
          const parsed = new URL(connectionString);
          parsed.searchParams.delete("sslmode");
          connectionString = parsed.toString();
        } catch {
          // Keep raw string
        }
      }
      const adapter = new PrismaPg({
        connectionString,
        max: process.env.VERCEL ? 5 : 10,
        idleTimeoutMillis: 15000,
        connectionTimeoutMillis: 8000,
        keepAlive: true,
        ssl: isLocal ? undefined : { rejectUnauthorized: false },
      });
      globalForPrisma.prisma = new PrismaClient({
        adapter,
        log:
          process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
      });
    } else {
      globalForPrisma.prisma = new PrismaClient({
        accelerateUrl:
          process.env.PRISMA_ACCELERATE_URL ??
          "prisma://localhost:5432/?api_key=dev",
        log:
          process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
      });
    }
  }
  return globalForPrisma.prisma;
}

const TENANT_SCOPED_MODELS = new Set([
  "Branch",
  "User",
  "Seat",
  "Shift",
  "Plan",
  "Student",
  "Membership",
  "Payment",
  "Attendance",
  "Expense",
  "DailyClosing",
  "AuditLog",
  "IdempotencyRecord",
  "Locker",
  "WaitlistEntry",
  "ConsentRecord",
  "RoomLayout",
  "TenantCounter",
  "SeatAssignment",
  "PauseRecord",
  "ActiveSession",
  "DailyBranchSummary",
  "FocusEvent",
  "StudentLead",
  "LeadActivity",
  "LeadTask",
]);

/**
 * Returns a tenant-isolated Prisma client that automatically injects `tenantId`
 * into every read and write operation on tenant-scoped models.
 */
export function createTenantPrismaClient(tenantId: string) {
  if (!tenantId || !tenantId.trim()) {
    throw new Error("createTenantPrismaClient requires a non-empty tenantId");
  }
  const scopedTenantId = tenantId.trim();

  return getPrismaClient().$extends({
    query: {
      $allModels: {
        async findMany({ model, args, query }) {
          if (TENANT_SCOPED_MODELS.has(model)) {
            args.where = { ...args.where, tenantId: scopedTenantId };
          }
          return query(args);
        },
        async findFirst({ model, args, query }) {
          if (TENANT_SCOPED_MODELS.has(model)) {
            args.where = { ...args.where, tenantId: scopedTenantId };
          }
          return query(args);
        },
        async count({ model, args, query }) {
          if (TENANT_SCOPED_MODELS.has(model)) {
            args.where = { ...args.where, tenantId: scopedTenantId };
          }
          return query(args);
        },
        async create({ model, args, query }) {
          if (TENANT_SCOPED_MODELS.has(model)) {
            args.data = {
              ...(args.data as Record<string, unknown>),
              tenantId: scopedTenantId,
            } as typeof args.data;
          }
          return query(args);
        },
        async upsert({ model, args, query }) {
          if (TENANT_SCOPED_MODELS.has(model)) {
            args.where = { ...args.where, tenantId: scopedTenantId };
            args.create = {
              ...(args.create as Record<string, unknown>),
              tenantId: scopedTenantId,
            } as typeof args.create;
          }
          return query(args);
        },
        async update({ model, args, query }) {
          if (TENANT_SCOPED_MODELS.has(model)) {
            args.where = { ...args.where, tenantId: scopedTenantId };
          }
          return query(args);
        },
        async updateMany({ model, args, query }) {
          if (TENANT_SCOPED_MODELS.has(model)) {
            args.where = { ...args.where, tenantId: scopedTenantId };
          }
          return query(args);
        },
        async delete({ model, args, query }) {
          if (TENANT_SCOPED_MODELS.has(model)) {
            args.where = { ...args.where, tenantId: scopedTenantId };
          }
          return query(args);
        },
        async deleteMany({ model, args, query }) {
          if (TENANT_SCOPED_MODELS.has(model)) {
            args.where = { ...args.where, tenantId: scopedTenantId };
          }
          return query(args);
        },
      },
    },
  });
}
