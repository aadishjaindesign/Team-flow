"use client";

import { Check, Lock, Repeat, SquareCheckBig, Timer } from "@/components/ui/icons";
import { useMemo } from "react";
import { Avatar, AvatarGroup, Card, EmptyState, SegmentedProgress } from "@/components/ui/display";
import { Tooltip } from "@/components/ui/overlay";
import { usePendingCount, useUsersMap } from "@/hooks/use-data";
import { PASTEL_CLASS, PRIORITY } from "@shared/constants";
import { dayKey, shiftKey } from "@shared/dates";
import { isTaskOverdue, isTerminal, taskProgress } from "@shared/domain";
import { byAssignee } from "@/lib/indexes";
import { cn, groupBy } from "@/lib/utils";
import { canUpdateTaskProgress, isSuperAdmin } from "@shared/permissions";
import { useAppStore, useCurrentUser } from "@/stores/app-store";
import { useUI } from "@/stores/ui-store";
import type { Task, User } from "@shared/types";
import { ListChecks } from "@/components/ui/icons";
import { DueLabel, PriorityBadge, StatusBadge, departmentName, taskColor } from "./indicators";
import { TaskActionsMenu } from "./task-actions-menu";
import { TaskCard } from "./task-card";
import { useTaskActions } from "./use-task-actions";

export function TaskListRow({ task, now, showAssignees = true }: { task: Task; now: Date; showAssignees?: boolean }) {
  const users = useUsersMap();
  const me = useCurrentUser();
  const org = useAppStore((s) => s.orgSettings);
  const followUps = usePendingCount(task.id);
  const openTask = useUI((s) => s.openTask);
  const { changeStatus } = useTaskActions();
  const overdue = isTaskOverdue(task, now);
  const done = task.status === "completed";
  const progress = taskProgress(task);
  const color = taskColor(task, org);
  const canToggle = canUpdateTaskProgress(me, task) && task.status !== "cancelled";

  return (
    // The whole row opens the task for mouse users; the title is the keyboard and screen reader control.
    <div
      onClick={() => openTask(task.id)}
      className={cn(
        "group flex cursor-pointer items-center gap-3 border-b border-line px-3 py-3 transition-colors last:border-b-0 hover:bg-hover/60 has-[button:focus-visible]:bg-hover sm:px-4",
        overdue && "bg-brand-soft/25",
      )}
    >
      <Tooltip content={done ? "Reopen" : task.approvalRequired ? "Submit for review" : "Mark complete"}>
        <button
          disabled={!canToggle}
          onClick={(e) => {
            e.stopPropagation();
            if (done) changeStatus(task, "in_progress");
            else changeStatus(task, task.approvalRequired ? "submitted" : "completed");
          }}
          className={cn(
            "flex size-[22px] shrink-0 items-center justify-center rounded-full border-[1.5px] transition-colors disabled:opacity-40",
            done ? "border-success bg-success text-white" : "border-line-strong hover:border-ink",
          )}
          aria-label={done ? "Reopen task" : "Complete task"}
        >
          {done && <Check className="size-3.5" strokeWidth={3} />}
        </button>
      </Tooltip>

      <span
        className={cn(
          PASTEL_CLASS[color],
          "hidden h-9 w-1 shrink-0 rounded-full bg-[var(--pastel-fg)] opacity-60 sm:block",
        )}
        aria-hidden
      />

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              openTask(task.id);
            }}
            className={cn(
              "min-w-0 truncate rounded text-left text-sm font-medium text-fg outline-none focus-visible:ring-2 focus-visible:ring-brand/50",
              done && "text-fg-3 line-through",
            )}
          >
            {task.title}
          </button>
          {task.resolutionForQueryId && isSuperAdmin(me) && (
            <Lock className="size-3.5 shrink-0 text-fg-3" aria-label="Confidential resolution task" />
          )}
          {task.recurrence && <Repeat className="size-3.5 shrink-0 text-fg-3" aria-label="Recurring" />}
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-fg-3">
          <span className={cn(PASTEL_CLASS[color], "font-medium text-[var(--pastel-fg)]")}>
            {departmentName(task.departmentId)}
          </span>
          <DueLabel task={task} now={now} />
          {overdue && <span className="font-semibold text-brand">Overdue</span>}
          {task.checklist.length > 0 && (
            <span className="inline-flex items-center gap-1">
              <SquareCheckBig className="size-3.5" />
              {task.checklist.filter((c) => c.done).length}/{task.checklist.length}
            </span>
          )}
          {followUps > 0 && (
            <span className="inline-flex items-center gap-1 text-brand">
              <Timer className="size-3.5" /> {followUps}
            </span>
          )}
        </div>
      </div>

      <div className="hidden w-32 md:block">
        <SegmentedProgress value={progress} segments={8} tone={done ? "success" : "ink"} />
      </div>
      <StatusBadge status={task.status} className="hidden lg:inline-flex" />
      <PriorityBadge priority={task.priority} className="hidden sm:inline-flex" />
      {showAssignees && (
        <div className="hidden w-20 justify-end sm:flex">
          <AvatarGroup users={task.assigneeIds.map((id) => users[id])} size={26} />
        </div>
      )}
      <TaskActionsMenu task={task} />
    </div>
  );
}

type Group = { key: string; label: string; tasks: Task[]; tone?: string };

/** Chronological list grouped by deadline. */
export function TaskList({
  tasks,
  now,
  showAssignees,
  emptyTitle = "No tasks here",
  emptyDescription,
}: {
  tasks: Task[];
  now: Date;
  showAssignees?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
}) {
  const groups = useMemo<Group[]>(() => {
    const today = dayKey(now);
    const tomorrow = shiftKey(today, 1);
    const weekEnd = shiftKey(today, 7);
    const g: Record<string, Group> = {
      overdue: { key: "overdue", label: "Overdue", tasks: [], tone: "text-brand" },
      today: { key: "today", label: "Today", tasks: [] },
      tomorrow: { key: "tomorrow", label: "Tomorrow", tasks: [] },
      week: { key: "week", label: "Next 7 days", tasks: [] },
      later: { key: "later", label: "Later", tasks: [] },
      done: { key: "done", label: "Completed & cancelled", tasks: [] },
    };
    for (const t of [...tasks].sort(
      (a, b) => a.dueAt.localeCompare(b.dueAt) || PRIORITY[a.priority].rank - PRIORITY[b.priority].rank,
    )) {
      const k = dayKey(t.dueAt);
      if (isTerminal(t.status)) g.done!.tasks.push(t);
      else if (isTaskOverdue(t, now)) g.overdue!.tasks.push(t);
      else if (k === today) g.today!.tasks.push(t);
      else if (k === tomorrow) g.tomorrow!.tasks.push(t);
      else if (k <= weekEnd) g.week!.tasks.push(t);
      else g.later!.tasks.push(t);
    }
    g.done!.tasks.reverse();
    return Object.values(g).filter((x) => x.tasks.length);
  }, [tasks, now]);

  if (!tasks.length)
    return (
      <Card>
        <EmptyState icon={ListChecks} title={emptyTitle} description={emptyDescription} />
      </Card>
    );

  return (
    <div className="flex flex-col gap-5">
      {groups.map((g) => (
        <section key={g.key} aria-label={g.label}>
          <h3 className={cn("mb-2 flex items-center gap-2 px-1 text-[13px] font-medium text-fg-2", g.tone)}>
            {g.label}
            <span className="rounded-full bg-hover px-2 text-xs leading-5 text-fg-3">{g.tasks.length}</span>
          </h3>
          <Card className="overflow-hidden">
            {g.tasks.map((t) => (
              <TaskListRow key={t.id} task={t} now={now} showAssignees={showAssignees} />
            ))}
          </Card>
        </section>
      ))}
    </div>
  );
}

/** Tasks grouped into swim-lanes by person or department. */
export function GroupedBoard({
  tasks,
  now,
  by,
  users,
}: {
  tasks: Task[];
  now: Date;
  by: "employee" | "department";
  users: User[];
}) {
  const lanes = useMemo(() => {
    if (by === "employee") {
      return users
        .filter((u) => u.status === "active")
        .map((u) => ({ id: u.id, user: u, label: u.name, sub: u.title, tasks: byAssignee(tasks).get(u.id) ?? [] }))
        .filter((l) => l.tasks.length);
    }
    const departments = groupBy(tasks, (t) => t.departmentId);
    return Object.entries(departments).map(([id, items]) => ({
      id,
      user: undefined,
      label: departmentName(id),
      sub: undefined,
      tasks: items,
    }));
  }, [tasks, users, by]);

  if (!lanes.length)
    return (
      <Card>
        <EmptyState icon={ListChecks} title="No tasks match these filters" />
      </Card>
    );

  return (
    <div className="scrollbar-thin -mx-4 flex gap-3 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
      {lanes.map((lane) => {
        const open = lane.tasks.filter((t) => !isTerminal(t.status));
        const overdue = open.filter((t) => isTaskOverdue(t, now)).length;
        return (
          <section
            key={lane.id}
            className="flex w-[300px] shrink-0 flex-col rounded-[20px] border border-line bg-[color-mix(in_srgb,var(--surface)_62%,transparent)]"
          >
            <header className="flex items-center gap-2.5 px-3.5 pb-2 pt-3.5">
              {lane.user && <Avatar user={lane.user} size={30} />}
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-[15px] font-medium">{lane.label}</h2>
                <p className="text-xs text-fg-3">
                  {open.length} open{overdue ? <span className="text-brand"> · {overdue} overdue</span> : null}
                </p>
              </div>
            </header>
            <div className="flex flex-col gap-2.5 px-2.5 pb-3">
              {[...lane.tasks]
                .sort(
                  (a, b) =>
                    Number(isTerminal(a.status)) - Number(isTerminal(b.status)) || a.dueAt.localeCompare(b.dueAt),
                )
                .map((t) => (
                  <TaskCard key={t.id} task={t} now={now} showStatus />
                ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
