import { NextResponse } from "next/server";
import type { StudySpaceDatabase } from "@/types";
import { isModuleEnabled } from "./tenant-meta";
import {
  WORKSPACE_MODULE_CATALOG,
  type ToggleableModuleKey,
} from "./workspace-modules";

/**
 * Returns a 403 JSON NextResponse if the requested workspace module is disabled
 * for the given tenant, or null when the module is active.
 */
export function requireModuleEnabled(
  db: StudySpaceDatabase,
  tenantId: string,
  key: ToggleableModuleKey
): NextResponse | null {
  if (isModuleEnabled(db, tenantId, key)) {
    return null;
  }
  const meta = WORKSPACE_MODULE_CATALOG.find((m) => m.key === key);
  const label = meta?.label || key;
  return NextResponse.json(
    {
      success: false,
      moduleDisabled: key,
      error: `${label} is turned off for this library. Enable it in Settings > Modules & Features if needed.`,
    },
    { status: 403 }
  );
}
