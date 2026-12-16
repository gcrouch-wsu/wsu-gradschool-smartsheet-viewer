"use client";

import { useState, useTransition } from "react";
import { Button, Card } from "@/components/admin/WorkspacePrimitives";
import type { ImportConflictResolution, ImportRowConflict } from "@/lib/local-sheets/conflicts";

type ImportScope = "registered" | "all";

type ImportSummary = {
  scope?: ImportScope;
  sheetsProcessed: number;
  reportsProcessed: number;
  rowsAdded: number;
  rowsSkipped: number;
  automationsAdded: number;
  automationsSkipped: number;
  attachmentsAdded: number;
  discussionsAdded: number;
  conflicts?: ImportRowConflict[];
  errors: string[];
};

function conflictCellKey(conflict: ImportRowConflict, columnId: number): string {
  return `${conflict.kind}:${conflict.resourceId}:${conflict.rowId}:${columnId}`;
}

export function SmartsheetImportCard() {
  const [scope, setScope] = useState<ImportScope>("registered");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const [conflicts, setConflicts] = useState<ImportRowConflict[]>([]);
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(() => new Set());
  const [pending, startTransition] = useTransition();
  const [resolving, startResolving] = useTransition();

  function runImport() {
    setError("");
    setNotice("");
    startTransition(async () => {
      try {
        const res = await fetch("/api/admin/smartsheet/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ scope }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          error?: string;
          summary?: ImportSummary;
        };
        if (!res.ok) {
          setError(data.error ?? "Import failed.");
          return;
        }
        const nextSummary = data.summary ?? null;
        const nextConflicts = nextSummary?.conflicts ?? [];
        setSummary(nextSummary);
        setConflicts(nextConflicts);
        setSelectedKeys(new Set());
        const usedScope = nextSummary?.scope ?? scope;
        setNotice(
          nextConflicts.length > 0
            ? `Import finished with ${nextConflicts.length} row(s) having differences from Smartsheet. Pick which changes to accept below.`
            : usedScope === "registered"
              ? "Import finished for registered sources. You can turn the Smartsheet API off and keep using the imported copy."
              : "Import finished for the full Smartsheet catalog. You can turn the Smartsheet API off and keep using the imported copy.",
        );
      } catch {
        setError("Import failed.");
      }
    });
  }

  function toggleCell(key: string, acceptIncoming: boolean) {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (acceptIncoming) next.add(key);
      else next.delete(key);
      return next;
    });
  }

  function selectAllIncoming() {
    const all = new Set<string>();
    for (const conflict of conflicts) {
      for (const change of conflict.changes) {
        all.add(conflictCellKey(conflict, change.columnId));
      }
    }
    setSelectedKeys(all);
  }

  function keepAllLocal() {
    setSelectedKeys(new Set());
  }

  function applySelectedChanges() {
    setError("");
    const resolutions: ImportConflictResolution[] = [];
    for (const conflict of conflicts) {
      const acceptedCells = conflict.changes
        .filter((change) => selectedKeys.has(conflictCellKey(conflict, change.columnId)))
        .map((change) => change.incomingCell);
      if (acceptedCells.length > 0) {
        resolutions.push({
          kind: conflict.kind,
          resourceId: conflict.resourceId,
          rowId: conflict.rowId,
          acceptedCells,
        });
      }
    }

    if (resolutions.length === 0) {
      setConflicts([]);
      setNotice("Kept all local values; no Smartsheet changes were applied.");
      return;
    }

    startResolving(async () => {
      try {
        const res = await fetch("/api/admin/smartsheet/import/resolve", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ resolutions }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          error?: string;
          rowsUpdated?: number;
          cellsUpdated?: number;
        };
        if (!res.ok) {
          setError(data.error ?? "Failed to apply selected changes.");
          return;
        }
        setConflicts([]);
        setSelectedKeys(new Set());
        setNotice(
          `Applied ${data.cellsUpdated ?? 0} Smartsheet field change(s) across ${data.rowsUpdated ?? 0} row(s).`,
        );
      } catch {
        setError("Failed to apply selected changes.");
      }
    });
  }

  return (
    <Card className="p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-3">
          <div className="space-y-1">
            <p className="text-sm font-medium text-ink">Import Smartsheet data</p>
            <p className="text-[12.5px] leading-5 text-sub">
              Copy sheets, reports, rows, attachments, discussions, and automation rules into this
              app&apos;s database. Requires the Smartsheet API to be on for the import only. When an
              existing row has changes in Smartsheet, you can review and pick which fields to update.
            </p>
          </div>

          <fieldset className="space-y-2" disabled={pending || resolving}>
            <legend className="sr-only">Import scope</legend>
            <label className="flex cursor-pointer items-start gap-2 text-sm text-ink">
              <input
                type="radio"
                name="import-scope"
                className="mt-1"
                checked={scope === "registered"}
                onChange={() => setScope("registered")}
              />
              <span>
                <span className="font-medium">Registered sources only</span>
                <span className="mt-0.5 block text-[12.5px] text-sub">
                  Import sheet IDs already listed under Sources. Skips the rest of the Smartsheet account.
                </span>
              </span>
            </label>
            <label className="flex cursor-pointer items-start gap-2 text-sm text-ink">
              <input
                type="radio"
                name="import-scope"
                className="mt-1"
                checked={scope === "all"}
                onChange={() => setScope("all")}
              />
              <span>
                <span className="font-medium">Import all</span>
                <span className="mt-0.5 block text-[12.5px] text-sub">
                  Pull every sheet and report visible in the Smartsheet catalog.
                </span>
              </span>
            </label>
          </fieldset>

          {summary ? (
            <p className="text-xs text-mist">
              Scope {summary.scope === "all" ? "all" : "registered"} · Sheets {summary.sheetsProcessed} ·
              Reports {summary.reportsProcessed} · Rows added {summary.rowsAdded} · Rows left untouched{" "}
              {summary.rowsSkipped}
              {summary.automationsAdded ? ` · Automations added ${summary.automationsAdded}` : ""}
              {summary.errors.length ? ` · ${summary.errors.length} errors` : ""}
            </p>
          ) : null}
          {notice ? <p className="text-xs text-ink">{notice}</p> : null}
          {error ? <p className="text-xs text-crimson">{error}</p> : null}
          {summary?.errors?.length ? (
            <ul className="mt-1 max-h-24 list-disc overflow-auto pl-4 text-xs text-crimson">
              {summary.errors.slice(0, 8).map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          ) : null}
        </div>
        <Button variant="primary" disabled={pending || resolving} onClick={runImport} className="shrink-0">
          {pending
            ? "Importing…"
            : scope === "registered"
              ? "Import registered"
              : "Import all"}
        </Button>
      </div>

      {conflicts.length > 0 ? (
        <div className="mt-4 space-y-3 border-t border-[color:var(--wsu-border)] pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-medium text-ink">
                Resolve Smartsheet changes ({conflicts.length}{" "}
                {conflicts.length === 1 ? "row" : "rows"})
              </p>
              <p className="text-xs text-sub">
                Compare your local database value against incoming Smartsheet changes and pick which
                updates to accept.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" disabled={resolving} onClick={selectAllIncoming}>
                Accept all Smartsheet
              </Button>
              <Button variant="outline" disabled={resolving} onClick={keepAllLocal}>
                Keep all local
              </Button>
              <Button variant="primary" disabled={resolving} onClick={applySelectedChanges}>
                {resolving
                  ? "Applying…"
                  : selectedKeys.size > 0
                    ? `Apply ${selectedKeys.size} change${selectedKeys.size === 1 ? "" : "s"}`
                    : "Keep local & dismiss"}
              </Button>
            </div>
          </div>

          <div className="max-h-96 space-y-3 overflow-y-auto pr-1">
            {conflicts.map((conflict) => (
              <div
                key={`${conflict.kind}:${conflict.resourceId}:${conflict.rowId}`}
                className="rounded-lg border border-[color:var(--wsu-border)] bg-white p-3"
              >
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-ink">
                    {conflict.resourceName} ·{" "}
                    {conflict.rowNumber ? `Row #${conflict.rowNumber}` : `Row ${conflict.rowId}`} —{" "}
                    <span className="font-normal text-sub">{conflict.rowLabel}</span>
                  </p>
                  <span className="text-[11px] text-mist">
                    {conflict.changes.length} {conflict.changes.length === 1 ? "field" : "fields"}
                  </span>
                </div>

                <div className="space-y-2">
                  {conflict.changes.map((change) => {
                    const key = conflictCellKey(conflict, change.columnId);
                    const acceptIncoming = selectedKeys.has(key);
                    return (
                      <div
                        key={key}
                        className="rounded border border-[color:var(--wsu-border)]/70 p-2 text-xs"
                      >
                        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                          <span className="font-medium text-ink">{change.columnTitle}</span>
                          <div className="inline-flex rounded-md border border-[color:var(--wsu-border)] bg-paper p-0.5">
                            <button
                              type="button"
                              disabled={resolving}
                              onClick={() => toggleCell(key, false)}
                              className={`rounded px-2 py-0.5 text-[11px] font-medium transition ${
                                !acceptIncoming
                                  ? "bg-white text-ink shadow-sm"
                                  : "text-sub hover:text-ink"
                              }`}
                            >
                              Keep local
                            </button>
                            <button
                              type="button"
                              disabled={resolving}
                              onClick={() => toggleCell(key, true)}
                              className={`rounded px-2 py-0.5 text-[11px] font-medium transition ${
                                acceptIncoming
                                  ? "bg-[color:var(--wsu-crimson)] text-white shadow-sm"
                                  : "text-sub hover:text-ink"
                              }`}
                            >
                              Use Smartsheet
                            </button>
                          </div>
                        </div>

                        <div className="grid gap-2 sm:grid-cols-2">
                          <div
                            className={`rounded border px-2 py-1 ${
                              !acceptIncoming
                                ? "border-amber-300 bg-amber-50/70 text-ink"
                                : "border-transparent bg-paper text-sub"
                            }`}
                          >
                            <span className="block text-[10px] font-semibold uppercase tracking-wide text-mist">
                              Local (current)
                            </span>
                            <span className="break-words">{change.localDisplay}</span>
                          </div>
                          <div
                            className={`rounded border px-2 py-1 ${
                              acceptIncoming
                                ? "border-emerald-400 bg-emerald-50/80 text-ink"
                                : "border-transparent bg-paper text-sub"
                            }`}
                          >
                            <span className="block text-[10px] font-semibold uppercase tracking-wide text-mist">
                              Smartsheet (incoming)
                            </span>
                            <span className="break-words">{change.incomingDisplay}</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </Card>
  );
}
