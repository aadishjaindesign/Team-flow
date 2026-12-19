"use client";

import { DateTimeField } from "@/components/ui/date-time";
import { Avatar } from "@/components/ui/display";
import { Select } from "@/components/ui/form";
import { FolderKanban } from "@/components/ui/icons";
import { useUsersMap } from "@/hooks/use-data";
import { useAppStore, useCurrentUser } from "@/stores/app-store";
import { useUI } from "@/stores/ui-store";
import { PRIORITY, TASK_STATUS, TASK_STATUS_ORDER } from "@shared/constants";
import { fmtRelativeDateTime, timeAgo } from "@shared/dates";
import { describeRecurrence, isTerminal } from "@shared/domain";
import {
  assignableUsers,
  canEditTask,
  canUpdateTaskProgress,
  hasPermission,
  isStatusLockedForReview,
} from "@shared/permissions";
import type { Priority, Task, TaskStatus } from "@shared/types";
import { PanelLink as Link } from "@/lib/panel-navigation";
import { useMemo } from "react";
import { toast } from "sonner";
import { AssigneePicker } from "./assignee-picker";
import { DueLabel, StatusBadge } from "./indicators";
import { useTaskActions } from "./use-task-actions";

function MetaRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[110px_1fr] items-center gap-3 py-1.5">
      <span className="text-[13px] text-fg-3">{label}</span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function TaskMetadata({ task, now }: { task: Task; now: Date }) {
  const me = useCurrentUser();
  const users = useUsersMap();
  const allUsers = useAppStore((s) => s.users);
  const project = useAppStore((s) => s.projects.find((p) => p.id === task.projectId));
  const store = useAppStore.getState;
  const ui = useUI.getState;
  const { changeStatus } = useTaskActions();
  const canEdit = canEditTask(me, task);
  const canProgress = canUpdateTaskProgress(me, task);
  const reviewLocked = isStatusLockedForReview(me, task);
  const candidates = useMemo(() => assignableUsers(me, allUsers, task.workspaceId), [me, allUsers, task.workspaceId]);
  return (
    <div className="mt-5 divide-y divide-line/60">
      <MetaRow label="Status">
        {canProgress && !reviewLocked ? (
          <Select
            value={task.status}
            onChange={(e) => changeStatus(task, e.target.value as TaskStatus)}
            className="h-9 max-w-[220px] text-[13px]"
            aria-label="Status"
          >
            {TASK_STATUS_ORDER.map((s) => (
              <option key={s} value={s}>
                {TASK_STATUS[s].label}
              </option>
            ))}
          </Select>
        ) : (
          <span className="flex flex-wrap items-center gap-2">
            <StatusBadge status={task.status} />
            {canProgress && reviewLocked && (
              <span className="text-xs text-fg-3">
                {task.status === "submitted" ? "Waiting for review" : "Approved by reviewer"}
              </span>
            )}
          </span>
        )}
      </MetaRow>
      <MetaRow label="Priority">
        {canEdit ? (
          <Select
            value={task.priority}
            onChange={(e) => store().updateTask(task.id, { priority: e.target.value as Priority })}
            className="h-9 max-w-[220px] text-[13px]"
            aria-label="Priority"
          >
            {(Object.keys(PRIORITY) as Priority[]).map((p) => (
              <option key={p} value={p}>
                {PRIORITY[p].label}
              </option>
            ))}
          </Select>
        ) : (
          <span className="text-sm">{PRIORITY[task.priority].label}</span>
        )}
      </MetaRow>
      <MetaRow label="Assigned to">
        {canEdit && hasPermission(me, "task.assign") ? (
          <AssigneePicker
            users={candidates}
            value={task.assigneeIds}
            onChange={(ids) =>
              ids.length &&
              store().updateTask(task.id, {
                assigneeIds: ids,
                ownerId: ids.includes(task.ownerId) ? task.ownerId : ids[0],
              })
            }
          />
        ) : (
          <div className="flex flex-wrap gap-2">
            {task.assigneeIds.map((id) => (
              <span key={id} className="inline-flex items-center gap-1.5 text-sm">
                <Avatar user={users[id]} size={24} /> {users[id]?.name}
              </span>
            ))}
          </div>
        )}
      </MetaRow>
      <MetaRow label="Deadline">
        {canEdit && !isTerminal(task.status) ? (
          <DateTimeField
            value={task.dueAt}
            onChange={(iso) => {
              store().updateTask(task.id, { dueAt: iso });
              toast.success("Deadline changed — reminders updated");
            }}
          />
        ) : (
          <DueLabel task={task} now={now} long className="text-sm" />
        )}
      </MetaRow>
      {task.startAt && <MetaRow label="Starts">{fmtRelativeDateTime(task.startAt)}</MetaRow>}
      {project && (
        <MetaRow label="Project">
          <Link
            href={`/projects?id=${project.id}`}
            onClick={() => ui().openTask(undefined)}
            className="inline-flex items-center gap-1.5 text-sm hover:underline"
          >
            <FolderKanban className="size-4 text-fg-3" /> {project.name}
          </Link>
        </MetaRow>
      )}
      {task.recurrence && <MetaRow label="Repeats">{describeRecurrence(task.recurrence)}</MetaRow>}
      <MetaRow label="Approval">
        <span className="text-sm">
          {task.approvalRequired
            ? `Required${task.reviewerId ? ` · reviewer ${users[task.reviewerId]?.name}` : ""}`
            : "Not required"}
        </span>
      </MetaRow>
      <MetaRow label="Created">
        <span className="text-[13px] text-fg-2">
          {users[task.createdBy]?.name} · {timeAgo(task.createdAt, now)}
        </span>
      </MetaRow>
    </div>
  );
}
