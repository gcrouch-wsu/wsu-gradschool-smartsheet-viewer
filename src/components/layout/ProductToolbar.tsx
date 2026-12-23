"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { headerIconButtonClass, headerPillButtonClass } from "@/components/auth/HeaderLogoutLink";
import { GuideBookIcon, LogoutIcon } from "@/components/layout/HeaderIcons";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { navigateToLogout } from "@/lib/okta/navigate-logout";

export type ProductToolbarVariant = "admin" | "forms";

interface ProductToolbarProps {
  variant: ProductToolbarVariant;
  displayName?: string;
  roleLabel?: string;
  showAdminGuide?: boolean;
  /** Forms: clear admin session when true; otherwise clear approver session. */
  isStaffSession?: boolean;
  loading?: boolean;
}

const iconButtonClass = `${headerIconButtonClass} disabled:opacity-60`;
const pillButtonClass = `${headerPillButtonClass} disabled:opacity-60`;

function initialsFromName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase() || "—";
}

export function ProductToolbar({
  variant,
  displayName = "",
  roleLabel = "",
  showAdminGuide = false,
  isStaffSession = false,
  loading = false,
}: ProductToolbarProps) {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      // Clears app cookies; Okta post-logout returns to site root (ITS-registered URI).
      navigateToLogout("/");
    } catch {
      setSigningOut(false);
      if (variant === "admin" || isStaffSession) {
        await fetch("/api/admin/session", { method: "DELETE" });
      } else {
        await fetch("/api/forms/approver/session", { method: "DELETE" });
      }
      router.replace(variant === "admin" ? "/admin/sign-in" : "/admin/sign-in?next=/admin/sources");
      router.refresh();
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-end gap-2">
        <div
          className="h-10 w-10 animate-pulse rounded-full border border-line-strong bg-[color:var(--wsu-stone)]"
          aria-hidden
        />
        <div
          className="h-10 w-24 animate-pulse rounded-full border border-line-strong bg-[color:var(--wsu-stone)]"
          aria-hidden
        />
      </div>
    );
  }

  const identityTooltip = [displayName, roleLabel].filter(Boolean).join(" · ");

  return (
    <div className="flex min-w-0 flex-wrap items-center justify-end gap-2">
      <div
        className="flex max-w-[11rem] min-w-0 items-center gap-2 rounded-full border border-line-strong bg-white py-1.5 pl-1.5 pr-3"
        title={identityTooltip}
      >
        <span
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--crimson-soft)] font-mono text-[10px] font-semibold text-crimson"
          aria-hidden
        >
          {initialsFromName(displayName)}
        </span>
        <span className="min-w-0 truncate text-[13px] font-semibold leading-none text-ink">{displayName}</span>
        <span className="sr-only">{identityTooltip}</span>
      </div>
      <NotificationBell />
      {showAdminGuide ? (
        <Link
          href="/instructions/admin"
          className={`${iconButtonClass} text-crimson hover:bg-[var(--crimson-soft)]`}
          title="Admin guide"
          aria-label="Admin guide"
        >
          <GuideBookIcon />
        </Link>
      ) : null}
      <button
        type="button"
        onClick={() => void handleSignOut()}
        disabled={signingOut}
        className={pillButtonClass}
        title={signingOut ? "Signing out…" : "Log out"}
        aria-label={signingOut ? "Signing out" : "Log out"}
      >
        <LogoutIcon />
        <span>{signingOut ? "Signing out…" : "Log out"}</span>
      </button>
    </div>
  );
}
