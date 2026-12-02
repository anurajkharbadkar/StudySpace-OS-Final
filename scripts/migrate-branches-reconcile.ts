import "dotenv/config";
import { getDatabase, saveDatabase } from "../src/lib/db";
import {
  backfillDefaultBranches,
  captureFinancialSnapshot,
  reconcileSnapshots,
} from "../src/lib/domain/reconciliation";

async function main() {
  const db = await getDatabase();
  const tenants = db.tenants ?? [];

  const beforeSnapshots = new Map(
    tenants.map((t) => [t.id, captureFinancialSnapshot(db, t.id)])
  );

  const { branchesCreated, recordsBackfilled } = backfillDefaultBranches(db);

  const results = tenants.map((t) => {
    const before = beforeSnapshots.get(t.id)!;
    const after = captureFinancialSnapshot(db, t.id);
    return reconcileSnapshots(before, after);
  });

  const anyMismatch = results.some((r) => !r.matched);
  if (anyMismatch) {
    console.error("Reconciliation FAILED:", JSON.stringify(results, null, 2));
    process.exit(1);
  }

  await saveDatabase(db);
  console.log(
    JSON.stringify(
      {
        status: "RECONCILED_OK",
        branchesCreated,
        recordsBackfilled,
        tenantsChecked: results.length,
        results,
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
