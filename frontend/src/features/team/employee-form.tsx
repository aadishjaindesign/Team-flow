"use client";
import { DEFAULT_DEPARTMENT, DEFAULT_WORKSPACE } from "@shared/config/organization";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/controls";
import { Field, Input, Select } from "@/components/ui/form";
import { DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/overlay";
import { cn } from "@/lib/utils";
import { saved, useAppStore } from "@/stores/app-store";
import { DEPARTMENTS, WORKSPACES } from "@shared/config/organization";
import { PASTELS, ROLES } from "@shared/constants";
import type { PastelKey, RegistrationRequest, RoleKey, User, WorkspaceId } from "@shared/types";
import { ACCESS, type Access } from "@shared/types";
import { useState } from "react";
import { MAX_JOB_TITLE_LENGTH, MAX_NAME_LENGTH, nameProblem, phoneProblem } from "@shared/validation";
import { toast } from "sonner";

export function EmployeeForm({
  user,
  request,
  onClose,
  sendInvite,
}: {
  user?: User;
  request?: RegistrationRequest;
  onClose: () => void;
  sendInvite: (id: string, email: string) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const users = useAppStore((s) => s.users);
  const scope = useAppStore((s) => s.workspace);
  const addUser = useAppStore((s) => s.addUser);
  const updateUser = useAppStore((s) => s.updateUser);
  const [v, setV] = useState({
    access: user?.access ?? [],
    name: user?.name ?? request?.name ?? "",
    email: user?.email ?? request?.email ?? "",
    phone: user?.phone ?? "",
    title: user?.title ?? "",
    role: (user?.role ?? "employee") as RoleKey,
    departmentId: user?.departmentId ?? DEFAULT_DEPARTMENT,
    managedDepartmentIds: user?.managedDepartmentIds ?? [],
    workspaceIds: user?.workspaceIds ?? ([scope === "all" ? DEFAULT_WORKSPACE : scope] as WorkspaceId[]),
    avatarColor: (user?.avatarColor ?? "blue") as PastelKey,
  });
  const [error, setError] = useState<string>();
  const save = async () => {
    const email = v.email.trim().toLowerCase();
    const problem = nameProblem(v.name) ?? (v.phone.trim() ? phoneProblem(v.phone) : undefined);
    if (problem) return setError(problem);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setError("Enter a valid email");
    if (users.some((u) => u.id !== user?.id && u.email.toLowerCase() === email))
      return setError("Email already in use");
    if (!v.workspaceIds.length) return setError("Choose at least one workspace");
    setBusy(true);
    const payload = {
      ...v,
      email,
      name: v.name.trim().replace(/\s+/g, " "),
      title: v.title.trim(),
      phone: v.phone.trim() || undefined,
      access: v.role === "employee" ? v.access : [],
      managedDepartmentIds: v.role === "manager" ? v.managedDepartmentIds : [],
    };
    const id = user ? user.id : request ? addUser(payload, request.id) : addUser(payload);
    if (user) updateUser(id, payload);
    if (!(await saved())) {
      setBusy(false);
      return;
    }
    toast.success(
      user ? "Employee updated" : request?.hasPassword ? "Approved. The employee can now sign in." : "Employee added",
    );
    onClose();
    if (request?.hasPassword) return;
    if (!user || (email !== user.email && user.status === "active")) await sendInvite(id, email);
  };
  return (
    <DialogContent size="lg" aria-describedby={undefined}>
      <DialogHeader>
        <DialogTitle>{user ? `Edit ${user.name}` : request ? "Review registration" : "Add employee"}</DialogTitle>
      </DialogHeader>
      <DialogBody className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" required error={error}>
          <Input
            aria-label="Full name"
            autoFocus
            value={v.name}
            onChange={(e) => setV({ ...v, name: e.target.value })}
            maxLength={MAX_NAME_LENGTH}
          />
        </Field>
        <Field label="Job title">
          <Input
            value={v.title}
            onChange={(e) => setV({ ...v, title: e.target.value })}
            maxLength={MAX_JOB_TITLE_LENGTH}
            placeholder="e.g. Graphic Designer"
          />
        </Field>
        <Field
          label="Email"
          required
          hint={
            user && v.email !== user.email
              ? "Changing email signs this member out and requires a new invite."
              : request?.hasPassword
                ? "Confirm the employee made this request before approving. Approval enables their chosen password."
                : request
                  ? "Verify this address before sharing the private activation link."
                  : !user
                    ? "Share the registration link after saving. The employee chooses their password."
                    : undefined
          }
        >
          <Input
            aria-label="Email"
            readOnly={!!request}
            disabled={user?.role === "super_admin"}
            type="email"
            value={v.email}
            onChange={(e) => setV({ ...v, email: e.target.value })}
          />
        </Field>
        <Field label="Phone (optional)">
          <Input
            type="tel"
            inputMode="tel"
            maxLength={20}
            placeholder="+91 98765 43210"
            value={v.phone}
            onChange={(e) => setV({ ...v, phone: e.target.value })}
          />
        </Field>
        <Field label="Role">
          <Select
            disabled={user?.role === "super_admin"}
            value={v.role}
            onChange={(e) => setV({ ...v, role: e.target.value as RoleKey })}
          >
            {ROLES.filter((r) => r.key !== "super_admin" || user?.role === "super_admin").map((r) => (
              <option key={r.key} value={r.key}>
                {r.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Department">
          <Select value={v.departmentId} onChange={(e) => setV({ ...v, departmentId: e.target.value })}>
            {DEPARTMENTS.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Workspaces">
          <div className="flex flex-wrap gap-3">
            {WORKSPACES.map((w) => (
              <label key={w.id} className="flex items-center gap-2 text-[13px]">
                <Checkbox
                  disabled={user?.role === "super_admin"}
                  checked={v.workspaceIds.includes(w.id)}
                  onCheckedChange={(c) =>
                    setV({
                      ...v,
                      workspaceIds: c ? [...v.workspaceIds, w.id] : v.workspaceIds.filter((x) => x !== w.id),
                    })
                  }
                />
                {w.name}
              </label>
            ))}
          </div>
        </Field>
        <Field label="Avatar colour">
          <div className="flex flex-wrap gap-1.5">
            {PASTELS.map((p) => (
              <button
                key={p.key}
                type="button"
                aria-label={p.label}
                onClick={() => setV({ ...v, avatarColor: p.key })}
                className={cn(
                  `pastel-${p.key}`,
                  "size-7 rounded-full border-2 bg-[var(--pastel-bg)]",
                  v.avatarColor === p.key ? "border-ink" : "border-transparent",
                )}
              />
            ))}
          </div>
        </Field>
        {v.role === "employee" && (
          <fieldset className="sm:col-span-2">
            <legend className="text-sm font-medium">Additional admin access</legend>
            <p className="mt-1 break-words text-xs text-fg-3">
              Only selected sections are added for {v.email || "this email"}. Private admin notes and the help desk
              inbox stay with the Super Admin.
            </p>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {(Object.keys(ACCESS) as Access[]).map((k) => (
                <label
                  key={k}
                  className={cn(
                    "flex cursor-pointer gap-2.5 rounded-xl border p-3",
                    v.access.includes(k) ? "border-brand/40 bg-brand-soft" : "border-line",
                  )}
                >
                  <Checkbox
                    aria-label={ACCESS[k][0]}
                    checked={v.access.includes(k)}
                    onCheckedChange={(on) =>
                      setV({ ...v, access: on ? [...v.access, k] : v.access.filter((x) => x !== k) })
                    }
                  />
                  <span className="flex-1 text-[13px] font-medium">
                    {ACCESS[k][0]}
                    <span className="mt-0.5 block text-xs font-normal text-fg-2">{ACCESS[k][1]}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {v.role === "manager" && (
          <Field label="Manages departments" className="sm:col-span-2">
            <div className="flex flex-wrap gap-1.5">
              {DEPARTMENTS.map((d) => {
                const on = v.managedDepartmentIds.includes(d.id);
                return (
                  <button
                    key={d.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() =>
                      setV({
                        ...v,
                        managedDepartmentIds: on
                          ? v.managedDepartmentIds.filter((x) => x !== d.id)
                          : [...v.managedDepartmentIds, d.id],
                      })
                    }
                    className={cn(
                      "h-8 rounded-full border px-3 text-xs font-medium",
                      on ? "border-ink bg-ink text-ink-fg" : "border-line text-fg-2",
                    )}
                  >
                    {d.name}
                  </button>
                );
              })}
            </div>
          </Field>
        )}
      </DialogBody>
      <DialogFooter>
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="primary" disabled={busy} onClick={save}>
          {busy
            ? "Saving…"
            : user
              ? "Save"
              : request?.hasPassword
                ? "Approve registration"
                : request
                  ? "Approve & create link"
                  : "Add employee"}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}
