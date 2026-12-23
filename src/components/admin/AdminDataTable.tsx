import Link from "next/link";
import type { ReactNode } from "react";
import {
  Table,
  TableBody,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/Table";

export const ADMIN_TABLE_PAGE_SIZE = 10;

/** Resolve a 1-based page number from `?page=` against a total item count. */
export function resolveAdminTablePage(
  rawPage: string | undefined,
  totalItems: number,
  pageSize: number = ADMIN_TABLE_PAGE_SIZE,
): number {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const requested = Number.parseInt(rawPage ?? "1", 10);
  if (!Number.isFinite(requested)) return 1;
  return Math.min(totalPages, Math.max(1, requested));
}

function pageHref(basePath: string, page: number): string {
  if (page <= 1) return basePath;
  const sep = basePath.includes("?") ? "&" : "?";
  return `${basePath}${sep}page=${page}`;
}

export function AdminDataTable<T>({
  headers,
  items,
  page = 1,
  basePath = "",
  onPageChange,
  pageSize = ADMIN_TABLE_PAGE_SIZE,
  minWidth,
  headerClassName,
  endAlignLastHeader = false,
  empty,
  getRowKey,
  renderRow,
  className = "",
}: {
  headers: string[];
  items: T[];
  /** Current 1-based page (already clamped). */
  page?: number;
  /** Path for URL pagination links, e.g. `/admin/sources`. */
  basePath?: string;
  /** Optional client-side pagination callback (renders buttons instead of links). */
  onPageChange?: (nextPage: number) => void;
  pageSize?: number;
  /** Optional min-width passed to the underlying <table> for horizontal scroll. */
  minWidth?: number | string;
  /** Kept for compatibility with callers; unused in semantic table mode. */
  columns?: number;
  /** Kept for compatibility with callers; unused in semantic table mode. */
  gridClassName?: string;
  /** Extra classes for the table header. */
  headerClassName?: string;
  /** Right-align the last header (use when the last column is action buttons). */
  endAlignLastHeader?: boolean;
  empty: ReactNode;
  getRowKey: (item: T) => string;
  /** Return `<TableCell>` (`<td>`) elements for each column. */
  renderRow: (item: T) => ReactNode;
  className?: string;
}) {
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const currentPage = Math.min(totalPages, Math.max(1, page));
  const start = (currentPage - 1) * pageSize;
  const pageItems = items.slice(start, start + pageSize);
  const showingFrom = items.length === 0 ? 0 : start + 1;
  const showingTo = Math.min(start + pageSize, items.length);
  const showPager = items.length > pageSize;

  const pagerBtnClass =
    "rounded-full border border-line-strong bg-white px-3 py-1.5 text-sm font-medium text-ink transition hover:border-mist hover:bg-[#faf7f8]";
  const pagerDisabledClass =
    "rounded-full border border-line bg-white/60 px-3 py-1.5 text-sm font-medium text-mist";

  return (
    <section className={`overflow-hidden rounded-xl border border-line bg-surface ${className}`}>
      {items.length === 0 ? (
        <div className="p-5">{empty}</div>
      ) : (
        <>
          <Table minWidth={minWidth}>
            <TableHeader className={`border-b border-line bg-[#fbf9fa] ${headerClassName ?? ""}`}>
              <TableRow plain>
                {headers.map((header, index) => {
                  const isLast = index === headers.length - 1;
                  return (
                    <TableHead
                      key={`${header}-${index}`}
                      className={endAlignLastHeader && isLast ? "text-right" : undefined}
                    >
                      {header}
                    </TableHead>
                  );
                })}
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-line">
              {pageItems.map((item) => (
                <TableRow
                  key={getRowKey(item)}
                  plain
                  className="transition hover:bg-[#fdfafb]"
                >
                  {renderRow(item)}
                </TableRow>
              ))}
            </TableBody>
          </Table>

          {showPager ? (
            <div className="flex flex-col gap-3 border-t border-line bg-[#fbf9fa] px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-sub">
                Showing {showingFrom}–{showingTo} of {items.length}
              </p>
              <div className="flex items-center gap-2">
                {currentPage > 1 ? (
                  onPageChange ? (
                    <button
                      type="button"
                      onClick={() => onPageChange(currentPage - 1)}
                      className={pagerBtnClass}
                    >
                      Previous
                    </button>
                  ) : (
                    <Link href={pageHref(basePath, currentPage - 1)} className={pagerBtnClass}>
                      Previous
                    </Link>
                  )
                ) : (
                  <span className={pagerDisabledClass}>Previous</span>
                )}
                <span className="font-mono text-xs uppercase tracking-wide text-sub">
                  Page {currentPage} of {totalPages}
                </span>
                {currentPage < totalPages ? (
                  onPageChange ? (
                    <button
                      type="button"
                      onClick={() => onPageChange(currentPage + 1)}
                      className={pagerBtnClass}
                    >
                      Next
                    </button>
                  ) : (
                    <Link href={pageHref(basePath, currentPage + 1)} className={pagerBtnClass}>
                      Next
                    </Link>
                  )
                ) : (
                  <span className={pagerDisabledClass}>Next</span>
                )}
              </div>
            </div>
          ) : (
            <div className="border-t border-line bg-[#fbf9fa] px-5 py-3">
              <p className="text-sm text-sub">
                Showing {showingFrom}–{showingTo} of {items.length}
              </p>
            </div>
          )}
        </>
      )}
    </section>
  );
}
