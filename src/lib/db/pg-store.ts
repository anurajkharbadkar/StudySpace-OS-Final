import { Pool } from "pg";
import type { StudySpaceDatabase } from "@/types";

let pool: Pool | null = null;
let tableInitialized = false;

function getPool(): Pool {
  if (!pool) {
    const rawConnectionString = process.env.DATABASE_URL;
    if (!rawConnectionString || !rawConnectionString.trim()) {
      throw new Error("DATABASE_URL is not configured.");
    }
    const isLocal =
      rawConnectionString.includes("localhost") ||
      rawConnectionString.includes("127.0.0.1");

    // Strip sslmode from URL so pg Pool honors our explicit ssl config across pg v8/Supabase pooler
    let cleanConnectionString = rawConnectionString.trim();
    if (!isLocal) {
      try {
        const parsed = new URL(cleanConnectionString);
        parsed.searchParams.delete("sslmode");
        cleanConnectionString = parsed.toString();
      } catch {
        // Keep raw string if URL parsing fails
      }
    }

    pool = new Pool({
      connectionString: cleanConnectionString,
      ssl: isLocal ? undefined : { rejectUnauthorized: false },
      max: 5,
    });
  }
  return pool;
}

async function ensureStateTable(clientPool: Pool): Promise<void> {
  if (tableInitialized) return;
  await clientPool.query(`
    CREATE TABLE IF NOT EXISTS studyspace_state (
      id TEXT PRIMARY KEY,
      payload JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  tableInitialized = true;
}

export async function loadFromPostgres(): Promise<unknown | null> {
  const clientPool = getPool();
  await ensureStateTable(clientPool);
  const res = await clientPool.query<{ payload: unknown }>(
    "SELECT payload FROM studyspace_state WHERE id = $1 LIMIT 1",
    ["primary"]
  );
  if (res.rows.length === 0) {
    return null;
  }
  return res.rows[0].payload;
}

export async function saveToPostgres(data: StudySpaceDatabase): Promise<void> {
  const clientPool = getPool();
  await ensureStateTable(clientPool);
  await clientPool.query(
    `
      INSERT INTO studyspace_state (id, payload, updated_at)
      VALUES ($1, $2::jsonb, NOW())
      ON CONFLICT (id) DO UPDATE
      SET payload = EXCLUDED.payload,
          updated_at = NOW()
    `,
    ["primary", JSON.stringify(data)]
  );
}
