import {
  BookOpen,
  Download,
  GraduationCap,
  Home,
  LogIn,
  LogOut,
  Printer,
  UserCog,
} from "lucide-react";

type HeaderIconProps = {
  className?: string;
};

/** Admin / staff workspace icon. */
export function AdminIcon({ className = "h-4 w-4 shrink-0" }: HeaderIconProps) {
  return <UserCog className={className} strokeWidth={1.75} aria-hidden="true" />;
}

/** Open book icon used consistently for Admin and Contributor guides. */
export function GuideBookIcon({ className = "h-4 w-4 shrink-0" }: HeaderIconProps) {
  return <BookOpen className={className} strokeWidth={1.75} aria-hidden="true" />;
}

/** Graduation cap icon for the Student portal. */
export function StudentPortalIcon({ className = "h-4 w-4 shrink-0" }: HeaderIconProps) {
  return <GraduationCap className={className} strokeWidth={1.75} aria-hidden="true" />;
}

/** Sign-in icon for Contributor sign in. */
export function ContributorSignInIcon({ className = "h-4 w-4 shrink-0" }: HeaderIconProps) {
  return <LogIn className={className} strokeWidth={1.75} aria-hidden="true" />;
}

export function PrintIcon({ className = "h-4 w-4 shrink-0" }: HeaderIconProps) {
  return <Printer className={className} strokeWidth={1.75} aria-hidden="true" />;
}

export function ExportCsvIcon({ className = "h-4 w-4 shrink-0" }: HeaderIconProps) {
  return <Download className={className} strokeWidth={1.75} aria-hidden="true" />;
}

export function HomeIcon({ className = "h-4 w-4 shrink-0" }: HeaderIconProps) {
  return <Home className={className} strokeWidth={1.75} aria-hidden="true" />;
}

export function LogoutIcon({ className = "h-4 w-4 shrink-0" }: HeaderIconProps) {
  return <LogOut className={className} strokeWidth={1.75} aria-hidden="true" />;
}
