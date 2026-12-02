import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

export function getPrismaClient(): PrismaClient {
  if (!globalForPrisma.prisma) {
    const connectionString = process.env.DATABASE_URL;
    if (connectionString && connectionString.trim()) {
      const adapter = new PrismaPg({ connectionString });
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
