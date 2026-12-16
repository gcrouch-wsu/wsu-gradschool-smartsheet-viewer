import { NextResponse } from "next/server";
import { requireAdminApiAccess } from "@/lib/admin-api";
import { auditFromPrincipal } from "@/lib/audit";
import { isDatabaseConfigEnabled } from "@/lib/config/config-db";
import { adminPrincipalToPrincipal } from "@/lib/identity";
import type { ImportConflictResolution } from "@/lib/local-sheets/conflicts";
import { applyImportConflictResolutions } from "@/lib/local-sheets/store";
import type { SheetCellJson } from "@/lib/local-sheets/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function parseResolutions(raw: unknown): ImportConflictResolution[] {
  if (!Array.isArray(raw)) return [];
  const valid: ImportConflictResolution[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const item = entry as Record<string, unknown>;
    const kind = item.kind === "report" ? "report" : item.kind === "sheet" ? "sheet" : null;
    const resourceId = typeof item.resourceId === "string" ? item.resourceId.trim() : "";
    const rowId = typeof item.rowId === "string" ? item.rowId.trim() : "";
    if (!kind || !resourceId || !rowId || !Array.isArray(item.acceptedCells)) continue;

    const acceptedCells: SheetCellJson[] = [];
    for (const cell of item.acceptedCells) {
      if (!cell || typeof cell !== "object") continue;
      const c = cell as Record<string, unknown>;
      const columnId = Number(c.columnId);
      if (!Number.isFinite(columnId)) continue;
      acceptedCells.push({
        columnId,
        value: c.value,
        displayValue: typeof c.displayValue === "string" ? c.displayValue : undefined,
        objectValue: c.objectValue,
        hyperlink: (c.hyperlink as { url?: string } | null | undefined) ?? undefined,
      });
    }
    if (acceptedCells.length > 0) {
      valid.push({ kind, resourceId, rowId, acceptedCells });
    }
  }
  return valid;
}

export async function POST(request: Request) {
  const auth = await requireAdminApiAccess();
  if (auth.response) {
    return auth.response;
  }

  if (!isDatabaseConfigEnabled()) {
    return NextResponse.json(
      { error: "DATABASE_URL is required to resolve import conflicts." },
      { status: 400 },
    );
  }

  const body = (await request.json().catch(() => ({}))) as { resolutions?: unknown };
  const resolutions = parseResolutions(body.resolutions);
  if (resolutions.length === 0) {
    return NextResponse.json({ error: "No conflict changes selected." }, { status: 400 });
  }

  try {
    const result = await applyImportConflictResolutions(resolutions);
    await auditFromPrincipal(
      auth.principal ? adminPrincipalToPrincipal(auth.principal) : null,
      "smartsheet.import.resolve",
      "sheets",
      "conflicts",
      result,
    );
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to apply conflict changes." },
      { status: 500 },
    );
  }
}
