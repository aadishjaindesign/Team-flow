"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DateTimeField } from "@/components/ui/date-time";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/overlay";
import { AssigneePicker } from "@/features/tasks/assignee-picker";
import { WORKSPACES } from "@shared/config/organization";
import { PASTELS, PASTEL_CLASS, PRIORITY, PROJECT_STATUS } from "@shared/constants";
import { dayKey, shiftKey, zonedToISO } from "@shared/dates";
import { cn } from "@/lib/utils";
import { hasPermission } from "@shared/permissions";
import { useAppStore, useCurrentUser } from "@/stores/app-store";
import { useUI } from "@/stores/ui-store";
import type { PastelKey, Priority, ProjectStatus, WorkspaceId } from "@shared/types";

export function ProjectFormDialog() {
  const state = useUI((s) => s.projectForm);
  const close = useUI((s) => s.closeProjectForm);
  return (
    <Dialog open={state.open} onOpenChange={(o) => !o && close()}>
      {state.open && <Inner />}
    </Dialog>
  );
}

function Inner() {
  const state = useUI((s) => s.projectForm);
  const close = useUI((s) => s.closeProjectForm);
  const me = useCurrentUser();
  const users = useAppStore((s) => s.users);
  const scope = useAppStore((s) => s.workspace);
  const editing = useAppStore((s) => (state.editId ? s.projects.find((p) => p.id === state.editId) : undefined));
  const createProject = useAppStore((s) => s.createProject);
  const updateProject = useAppStore((s) => s.updateProject);
  const today = dayKey(new Date());
  const [v, setV] = useState({
    name: editing?.name ?? "",
    description: editing?.description ?? "",
    workspaceId: (editing?.workspaceId ?? (scope !== "all" ? scope : me.workspaceIds[0])) as WorkspaceId,
    managerId: editing?.managerId ?? me.id,
    memberIds: editing?.memberIds ?? [],
    startDate: editing?.startDate ?? zonedToISO(today, "10:00"),
    deadline: editing?.deadline ?? zonedToISO(shiftKey(today, 30), "18:00"),
    priority: (editing?.priority ?? "medium") as Priority,
    status: (editing?.status ?? "planning") as ProjectStatus,
    color: (editing?.color ?? "blue") as PastelKey,
  });
  const [error, setError] = useState<string>();
  const candidates = users.filter((u) => u.status === "active" && u.workspaceIds.includes(v.workspaceId));

  const save = () => {
    if (v.name.trim().length < 2) return setError("Name the project");
    if (v.deadline < v.startDate) return setError("Deadline must be after the start date");
    if (editing) updateProject(editing.id, { ...v, name: v.name.trim() });
    else createProject({ ...v, name: v.name.trim() });
    toast.success(editing ? "Project updated" : "Project created");
    close();
  };

  return (
    <DialogContent size="lg" aria-describedby={undefined}>
      <DialogHeader>
        <DialogTitle>{editing ? "Edit project" : "Create project"}</DialogTitle>
      </DialogHeader>
      <DialogBody className="flex flex-col gap-4">
        <Field label="Project name" required error={error}>
          <Input
            autoFocus
            value={v.name}
            onChange={(e) => setV({ ...v, name: e.target.value })}
            placeholder="e.g. Admission Campaign 2027"
          />
        </Field>
        <Field label="Description">
          <Textarea rows={2} value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Workspace">
            <Select value={v.workspaceId} onChange={(e) => setV({ ...v, workspaceId: e.target.value as WorkspaceId })}>
              {WORKSPACES.filter((w) => me.workspaceIds.includes(w.id)).map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Priority">
            <Select value={v.priority} onChange={(e) => setV({ ...v, priority: e.target.value as Priority })}>
              {(Object.keys(PRIORITY) as Priority[]).map((p) => (
                <option key={p} value={p}>
                  {PRIORITY[p].label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Status">
            <Select value={v.status} onChange={(e) => setV({ ...v, status: e.target.value as ProjectStatus })}>
              {(Object.keys(PROJECT_STATUS) as ProjectStatus[]).map((s) => (
                <option key={s} value={s}>
                  {PROJECT_STATUS[s].label}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Project manager">
            <Select value={v.managerId} onChange={(e) => setV({ ...v, managerId: e.target.value })}>
              {candidates
                .filter((u) => hasPermission(u, "project.create"))
                .map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
            </Select>
          </Field>
          <Field label="Assigned team">
            <AssigneePicker
              users={candidates}
              value={v.memberIds}
              onChange={(ids) => setV({ ...v, memberIds: ids })}
              placeholder="Add team members"
            />
          </Field>
          <Field label="Start">
            <DateTimeField value={v.startDate} onChange={(x) => setV({ ...v, startDate: x })} />
          </Field>
          <Field label="Deadline">
            <DateTimeField value={v.deadline} onChange={(x) => setV({ ...v, deadline: x })} />
          </Field>
        </div>
        <Field label="Colour">
          <div className="flex flex-wrap gap-2">
            {PASTELS.map((p) => (
              <button
                key={p.key}
                type="button"
                aria-label={p.label}
                aria-pressed={v.color === p.key}
                onClick={() => setV({ ...v, color: p.key })}
                className={cn(
                  PASTEL_CLASS[p.key],
                  "size-8 rounded-full border-2 bg-[var(--pastel-bg)]",
                  v.color === p.key ? "border-ink" : "border-transparent",
                )}
              />
            ))}
          </div>
        </Field>
      </DialogBody>
      <DialogFooter>
        <Button variant="ghost" onClick={close}>
          Cancel
        </Button>
        <Button variant="primary" onClick={save}>
          {editing ? "Save" : "Create project"}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}
