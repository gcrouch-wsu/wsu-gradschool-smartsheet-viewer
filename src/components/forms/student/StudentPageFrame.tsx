import type { ReactNode } from "react";
import { Breadcrumbs, type BreadcrumbItem } from "@/components/layout/Breadcrumbs";
import { HeaderLogoutLink, HeaderSignedInIdentity } from "@/components/auth/HeaderLogoutLink";
import { FormBrandHeader } from "@/components/forms/submission/FormBrandHeader";
import { StudentPreviewBanner } from "@/components/forms/student/StudentPreviewBanner";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { readStudentPortalEmail } from "@/lib/forms/student-portal-access";
import { resolveContributorPrincipal } from "@/lib/identity";

export async function StudentPageFrame({
  breadcrumbs,
  eyebrow = "Graduate School Student Portal",
  title,
  description,
  actions,
  headingTourId,
  showSignOut = true,
  signOutHref = "/api/auth/okta/logout?next=/student",
  previewEmail = null,
  children,
}: {
  breadcrumbs?: BreadcrumbItem[];
  eyebrow?: string;
  title?: string;
  description?: string;
  actions?: ReactNode;
  headingTourId?: string;
  /** Hide on the signed-out student login screen. */
  showSignOut?: boolean;
  /** Shared Okta-aware logout URL; override for contributor sessions. */
  signOutHref?: string;
  /** When set, show the admin preview banner and hide account tools. */
  previewEmail?: string | null;
  children: ReactNode;
}) {
  const previewMode = Boolean(previewEmail);
  const [portal, principal] = previewMode
    ? [{ email: previewEmail, preview: true }, null]
    : await Promise.all([readStudentPortalEmail(), resolveContributorPrincipal()]);
  const identityEmail = principal?.email ?? portal.email ?? null;
  const identityName = principal?.displayName?.trim() || identityEmail;

  return (
    <div className="min-h-screen bg-[color:var(--wsu-stone,#f7f5f2)] text-[color:var(--wsu-ink)]">
      <FormBrandHeader
        maxWidthClassName="max-w-6xl"
        actionsLabel="Account"
        actions={
          previewMode ? null : (
            <div className="flex items-center gap-2">
              {identityName ? (
                <HeaderSignedInIdentity name={identityName} email={identityEmail} />
              ) : null}
              <NotificationBell />
              {showSignOut ? <HeaderLogoutLink href={signOutHref} labeled /> : null}
            </div>
          )
        }
      />
      <main className="px-4 py-8 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-6xl">
          {previewEmail ? <StudentPreviewBanner email={previewEmail} /> : null}
          {breadcrumbs && breadcrumbs.length > 0 ? <Breadcrumbs items={breadcrumbs} /> : null}
          <header className="mb-6 flex flex-wrap items-start justify-between gap-3">
            <div data-tour={headingTourId}>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[color:var(--wsu-crimson)]">{eyebrow}</p>
              {title ? <h1 className="mt-2 text-3xl font-semibold tracking-tight">{title}</h1> : null}
              {description ? <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[color:var(--wsu-muted)]">{description}</p> : null}
            </div>
            {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
          </header>
          {children}
        </div>
      </main>
    </div>
  );
}
