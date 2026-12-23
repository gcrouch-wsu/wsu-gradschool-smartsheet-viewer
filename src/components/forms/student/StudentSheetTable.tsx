"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ADMIN_TABLE_PAGE_SIZE,
  AdminDataTable,
  resolveAdminTablePage,
} from "@/components/admin/AdminDataTable";
import { TableCell } from "@/components/ui/Table";
import { EmptyState } from "@/components/admin/WorkspacePrimitives";
import { StudentLoginForm } from "@/components/forms/student/StudentLoginForm";
import {
  STUDENT_MY_SHEETS_TOUR_STEPS,
  STUDENT_MY_SHEETS_TOUR_STORAGE_KEY,
} from "@/components/forms/student/student-tours";
import { ProductTour } from "@/components/ui/ProductTour";
import { TourHowToButton } from "@/components/ui/ProductTourHost";
import { useProductTour } from "@/hooks/useProductTour";

type SheetSummary = {
  sheetId: string;
  name: string;
  slug: string;
  ownedRowCount: number;
};

export function StudentSheetTable({
  initialEmail,
  page = "1",
  oktaEnabled = false,
  errorMessage = null,
  previewMode = false,
}: {
  initialEmail: string | null;
  page?: string;
  oktaEnabled?: boolean;
  errorMessage?: string | null;
  previewMode?: boolean;
}) {
  const [sheets, setSheets] = useState<SheetSummary[]>([]);
  const [email, setEmail] = useState(initialEmail);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(Boolean(initialEmail));
  const [error, setError] = useState("");
  const tour = useProductTour(STUDENT_MY_SHEETS_TOUR_STORAGE_KEY, {
    enabled: Boolean(email) && !loading,
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/forms/student/sheets");
      const data = (await response.json().catch(() => null)) as {
        email?: string;
        sheets?: SheetSummary[];
        error?: string;
      } | null;
      if (!response.ok) {
        if (response.status === 401) {
          setEmail(null);
          setSheets([]);
          return;
        }
        throw new Error(data?.error ?? "Unable to load your submissions.");
      }
      setEmail(data?.email ?? null);
      setSheets(Array.isArray(data?.sheets) ? data.sheets : []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load your submissions.");
      setSheets([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialEmail) void load();
  }, [initialEmail, load]);

  const matchingSheets = useMemo(() => {
    const term = query.trim().toLowerCase();
    return term ? sheets.filter((sheet) => sheet.name.toLowerCase().includes(term)) : sheets;
  }, [query, sheets]);
  const currentPage = resolveAdminTablePage(page, matchingSheets.length);

  if (!email) {
    if (previewMode) {
      return (
        <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          Unable to load this student preview.
        </p>
      );
    }
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-[color:var(--wsu-border)] bg-white p-6 shadow-sm sm:p-8">
        <StudentLoginForm
          returnHref="/student"
          oktaEnabled={oktaEnabled}
          errorMessage={errorMessage}
        />
      </div>
    );
  }

  return (
    <section className="rounded-xl border border-line bg-surface">
      <div className="flex flex-col gap-3 border-b border-line px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <p data-tour="sm-heading" className="text-sm font-medium text-sub">
          {loading
            ? "Loading sheets…"
            : `${matchingSheets.length} ${matchingSheets.length === 1 ? "sheet" : "sheets"} linked to your WSU email`}
        </p>
        <div className="flex w-full items-center gap-2 sm:max-w-sm">
          <label className="block min-w-0 flex-1" data-tour="sm-search">
            <span className="sr-only">Search submission sheets</span>
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search sheets…"
              className="w-full rounded-lg border border-line bg-white px-3 py-2 text-sm outline-none transition focus:border-crimson focus:ring-1 focus:ring-crimson"
            />
          </label>
          <TourHowToButton onClick={tour.startTour} labeled={false} />
        </div>
      </div>

      {loading ? <p className="px-5 py-6 text-sm text-sub">Loading submissions…</p> : null}
      {error ? (
        <p role="alert" className="m-5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </p>
      ) : null}
      {!loading && !error ? (
        <div data-tour="sm-table">
          <AdminDataTable
            headers={["Sheet", "My rows", "Open"]}
            items={matchingSheets}
            page={currentPage}
            basePath="/student"
            pageSize={ADMIN_TABLE_PAGE_SIZE}
            columns={3}
            endAlignLastHeader
            getRowKey={(sheet) => sheet.sheetId}
            empty={
              <EmptyState
                icon={<span className="text-sm font-semibold">S</span>}
                title="No submission sheets found"
                description="There are no available sheets where your Student Email appears."
                variant="panel"
              />
            }
            renderRow={(sheet) => (
              <>
                <TableCell className="min-w-0">
                  <p className="font-medium text-ink">{sheet.name}</p>
                  <p className="mt-1 text-xs text-sub">Submission sheet</p>
                </TableCell>
                <TableCell className="text-sm text-sub">
                  {sheet.ownedRowCount} submission{sheet.ownedRowCount === 1 ? "" : "s"}
                </TableCell>
                <TableCell className="text-right">
                  <Link
                    href={`/student/${encodeURIComponent(sheet.sheetId)}`}
                    data-tour="sm-open"
                    className="inline-flex rounded-lg border border-line-strong bg-white px-3 py-2 text-sm font-medium text-ink transition hover:border-mist hover:bg-[#faf7f8]"
                  >
                    Open
                  </Link>
                </TableCell>
              </>
            )}
          />
        </div>
      ) : null}

      <ProductTour
        open={tour.open}
        steps={STUDENT_MY_SHEETS_TOUR_STEPS}
        stepIndex={tour.stepIndex}
        onStepIndexChange={tour.setStepIndex}
        onClose={tour.closeTour}
        onComplete={tour.completeTour}
      />
    </section>
  );
}
