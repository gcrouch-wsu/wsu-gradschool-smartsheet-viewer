"use client";

import { useState } from "react";
import { AdminDataTable } from "@/components/admin/AdminDataTable";
import { Button, EmptyState } from "@/components/admin/WorkspacePrimitives";
import { TableCell } from "@/components/ui/Table";
import { useToast } from "@/components/ui/Toast";
import type { PrincipalCapability } from "@/lib/identity/principal";
import type { RolePermissionMatrix } from "@/lib/platform-user-types";
import {
  isStudentPortalCapabilityLocked,
  OWNER_LOCKED_CAPABILITIES,
} from "@/lib/platform-user-types";

interface RolesMatrixManagerProps {
  initialMatrix: RolePermissionMatrix;
}

const CAPABILITY_LABELS: Record<PrincipalCapability, string> = {
  "admin.manage": "Admin workspace",
  "admin.owner": "Owner",
  "forms.admin": "Forms admin",
  "forms.approver": "Form approver",
  "forms.coordinator": "Coordinator",
  "forms.student": "Student portal",
  "contributor.edit": "Contributor edit",
  viewer: "Viewer",
};

export function RolesMatrixManager({ initialMatrix }: RolesMatrixManagerProps) {
  const { addToast } = useToast();
  const [matrix, setMatrix] = useState(initialMatrix);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);

  function toggle(roleId: string, capability: PrincipalCapability) {
    if (roleId === "owner" && (OWNER_LOCKED_CAPABILITIES as readonly string[]).includes(capability)) {
      addToast("Owner always keeps admin.owner and admin.manage.", "error");
      return;
    }
    if (isStudentPortalCapabilityLocked(roleId, capability)) {
      addToast(
        roleId === "student"
          ? "Student always keeps Student portal."
          : "Student portal is only for the Student role.",
        "error",
      );
      return;
    }
    setMatrix((prev) => ({
      ...prev,
      matrix: {
        ...prev.matrix,
        [roleId]: {
          ...prev.matrix[roleId],
          [capability]: !prev.matrix[roleId]?.[capability],
        },
      },
    }));
    setDirty(true);
  }

  async function save() {
    setBusy(true);
    try {
      const updates: Record<string, string[]> = {};
      for (const role of matrix.roles) {
        updates[role.id] = matrix.capabilities.filter((c) => matrix.matrix[role.id]?.[c]);
      }
      const res = await fetch("/api/admin/roles", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ updates }),
      });
      const body = (await res.json().catch(() => null)) as RolePermissionMatrix & { message?: string };
      if (!res.ok) {
        addToast(body?.message ?? "Unable to save roles.", "error");
        return;
      }
      setMatrix(body);
      setDirty(false);
      addToast("Role permissions saved.", "success");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-mist">
          Turn capabilities on or off per role. Changes apply on the next request for signed-in users.
        </p>
        <Button type="button" onClick={save} disabled={busy || !dirty}>
          Save changes
        </Button>
      </div>

      <AdminDataTable
        headers={["Role", ...matrix.capabilities.map((cap) => CAPABILITY_LABELS[cap] ?? cap)]}
        items={matrix.roles}
        page={1}
        pageSize={50}
        minWidth={720}
        getRowKey={(role) => role.id}
        empty={
          <EmptyState
            icon={<span className="text-sm font-semibold">R</span>}
            title="No roles configured"
            description="Roles and capabilities will appear here once configured."
            variant="panel"
          />
        }
        renderRow={(role) => (
          <>
            <TableCell className="sticky left-0 bg-white">
              <div className="font-medium text-ink">{role.label}</div>
              {role.description ? <div className="text-xs text-mist">{role.description}</div> : null}
            </TableCell>
            {matrix.capabilities.map((cap) => {
              const locked =
                (role.id === "owner" &&
                  (OWNER_LOCKED_CAPABILITIES as readonly string[]).includes(cap)) ||
                isStudentPortalCapabilityLocked(role.id, cap);
              const checked = Boolean(matrix.matrix[role.id]?.[cap]);
              return (
                <TableCell key={cap} className="text-center">
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={locked || busy}
                    onChange={() => toggle(role.id, cap)}
                    aria-label={`${role.label} ${cap}`}
                  />
                </TableCell>
              );
            })}
          </>
        )}
      />
    </div>
  );
}
