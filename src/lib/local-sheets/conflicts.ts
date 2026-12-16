import type { SheetCellJson } from "@/lib/local-sheets/types";

export type ImportCellConflict = {
  columnId: number;
  columnTitle: string;
  localDisplay: string;
  incomingDisplay: string;
  incomingCell: SheetCellJson;
};

export type ImportRowConflict = {
  kind: "sheet" | "report";
  resourceId: string;
  resourceName: string;
  rowId: string;
  rowNumber: number | null;
  rowLabel: string;
  changes: ImportCellConflict[];
};

export type ImportConflictResolution = {
  kind: "sheet" | "report";
  resourceId: string;
  rowId: string;
  acceptedCells: SheetCellJson[];
};

/** Normalizes a cell's visible/stored value to a comparable string. */
export function cellComparisonText(cell: SheetCellJson | undefined): string {
  if (!cell) return "";
  if (typeof cell.displayValue === "string" && cell.displayValue.trim() !== "") {
    return cell.displayValue.trim();
  }
  if (cell.value !== undefined && cell.value !== null) {
    if (typeof cell.value === "string") return cell.value.trim();
    if (typeof cell.value === "number" || typeof cell.value === "boolean") return String(cell.value);
    return JSON.stringify(cell.value);
  }
  if (cell.objectValue !== undefined && cell.objectValue !== null) {
    return JSON.stringify(cell.objectValue);
  }
  return "";
}

/** Builds a columnId -> title lookup from Smartsheet column definitions. */
export function columnTitleMap(columns: unknown[]): Map<number, string> {
  const map = new Map<number, string>();
  for (const col of columns) {
    if (!col || typeof col !== "object") continue;
    const c = col as { id?: unknown; title?: unknown };
    const id = Number(c.id);
    if (Number.isFinite(id)) {
      map.set(id, typeof c.title === "string" && c.title.trim() ? c.title.trim() : `Column ${id}`);
    }
  }
  return map;
}

/** Compares existing DB cells with incoming Smartsheet cells and returns only changed columns. */
export function diffRowCells(
  columns: Map<number, string>,
  localCells: SheetCellJson[],
  incomingCells: SheetCellJson[],
): ImportCellConflict[] {
  const localByCol = new Map<number, SheetCellJson>();
  for (const cell of localCells) {
    localByCol.set(Number(cell.columnId), cell);
  }
  const incomingByCol = new Map<number, SheetCellJson>();
  for (const cell of incomingCells) {
    incomingByCol.set(Number(cell.columnId), cell);
  }

  const allColIds = new Set<number>([...localByCol.keys(), ...incomingByCol.keys()]);
  const changes: ImportCellConflict[] = [];

  for (const columnId of allColIds) {
    const localCell = localByCol.get(columnId);
    const incomingCell = incomingByCol.get(columnId);
    const localDisplay = cellComparisonText(localCell);
    const incomingDisplay = cellComparisonText(incomingCell);
    if (localDisplay === incomingDisplay) continue;

    changes.push({
      columnId,
      columnTitle: columns.get(columnId) ?? `Column ${columnId}`,
      localDisplay: localDisplay || "(empty)",
      incomingDisplay: incomingDisplay || "(empty)",
      incomingCell: incomingCell ?? { columnId, value: "" },
    });
  }

  return changes;
}

/** Picks a short human-readable label for a row from its first non-empty cell. */
export function pickRowLabel(cells: SheetCellJson[], rowNumber: number | null, rowId: string): string {
  for (const cell of cells) {
    const text = cellComparisonText(cell);
    if (text) {
      return text.length > 60 ? `${text.slice(0, 57)}...` : text;
    }
  }
  return rowNumber ? `Row #${rowNumber}` : `Row ${rowId}`;
}

/** Replaces only the accepted column cells inside an existing row's cell array. */
export function mergeAcceptedCells(
  existingCells: SheetCellJson[],
  acceptedCells: SheetCellJson[],
): SheetCellJson[] {
  const acceptedByCol = new Map<number, SheetCellJson>();
  for (const cell of acceptedCells) {
    acceptedByCol.set(Number(cell.columnId), cell);
  }
  const merged: SheetCellJson[] = [];
  const seen = new Set<number>();

  for (const cell of existingCells) {
    const colId = Number(cell.columnId);
    seen.add(colId);
    merged.push(acceptedByCol.get(colId) ?? cell);
  }
  for (const [colId, cell] of acceptedByCol.entries()) {
    if (!seen.has(colId)) {
      merged.push(cell);
    }
  }
  return merged;
}
