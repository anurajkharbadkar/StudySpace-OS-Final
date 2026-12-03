import { Pool } from "pg";
import type { StudySpaceDatabase } from "@/types";

let pool: Pool | null = null;
let tableInitialized = false;

function getPool(): Pool {
  if (!pool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString || !connectionString.trim()) {
      throw new Error("DATABASE_URL is not configured.");
    }
    const isLocal =
      connectionString.includes("localhost") ||
      connectionString.includes("127.0.0.1");
    pool = new Pool({
      connectionString,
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
