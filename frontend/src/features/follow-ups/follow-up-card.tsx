"use client";

import { Avatar } from "@/components/ui/display";
import {
  AlarmClockOff,
  Building,
  CalendarClock,
  Check,
  ChevronDown,
  Eye,
  FolderKanban,
  ListTodo,
  Lock,
  MessageSquareLock,
  Repeat,
  RotateCcw,
  User,
} from "@/components/ui/icons";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Tooltip,
} from "@/components/ui/overlay";
import { PriorityBadge } from "@/features/tasks/indicators";
import { useUsersMap } from "@/hooks/use-data";
import { cn } from "@/lib/utils";
import { useAppStore, useCurrentUser } from "@/stores/app-store";
import { useUI } from "@/stores/ui-store";
import { PRIORITY, SNOOZE_OPTIONS } from "@shared/constants";
import { fmtTime, relativeDay, timeAgo } from "@shared/dates";
import { followUpBucket, followUpDueAt } from "@shared/domain";
import { canManageFollowUp, isSuperAdmin } from "@shared/permissions";
import type { FollowUp } from "@shared/types";
import { toast } from "sonner";

export function SnoozeMenu({ f, size = "sm" }: { f: FollowUp; size?: "sm" | "md" }) {
  const snooze = useAppStore((s) => s.snoozeFollowUp);
  const setReschedule = useUI((s) => s.setReschedule);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          onClick={(e) => e.stopPropagation()}
          className={cn(
            "inline-flex items-center gap-1 rounded-[9px] border border-line bg-surface font-medium text-fg-2 transition-colors hover:bg-hover hover:text-fg",
            size === "sm" ? "h-8 px-2.5 text-xs" : "h-9 px-3 text-[13px]",
          )}
        >
          <AlarmClockOff className="size-3.5" /> Snooze <ChevronDown className="size-3" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48" onClick={(e) => e.stopPropagation()}>
        {SNOOZE_OPTIONS.map((o) => (
          <DropdownMenuItem
            key={o.minutes}
            onSelect={() => {
              snooze(f.id, o.minutes);
              toast.success(`Snoozed for ${o.label}`, { description: f.title });
            }}
          >
            {o.label}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => setReschedule(f.id, "snooze")}>Custom snooze…</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function FollowUpCard({
  f,
  now,
  compact,
  showDate,
}: {
  f: FollowUp;
  now: Date;
  compact?: boolean;
  showDate?: boolean;
}) {
  const users = useUsersMap();
  const me = useCurrentUser();
  const task = useAppStore((s) => (f.taskId ? s.tasks.find((t) => t.id === f.taskId) : undefined));
  const project = useAppStore((s) => (f.projectId ? s.projects.find((p) => p.id === f.projectId) : undefined));
  const query = useAppStore((s) => (f.queryId ? s.queries.find((q) => q.id === f.queryId) : undefined));
  const complete = useAppStore((s) => s.completeFollowUp);
  const reopen = useAppStore((s) => s.reopenFollowUp);
  const { openFollowUp, openTask, setReschedule } = useUI.getState();
  const bucket = followUpBucket(f, now);
  const due = followUpDueAt(f);
  const related = f.relatedUserId ? users[f.relatedUserId] : undefined;
  const canManage = canManageFollowUp(me, f);
  const pending = f.status === "pending";

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => openFollowUp(f.id)}
      onKeyDown={(e) => e.key === "Enter" && openFollowUp(f.id)}
      className={cn(
        "group flex gap-3 rounded-[14px] border bg-surface text-left outline-none transition-shadow hover:shadow-[0_4px_14px_-8px_rgba(24,24,27,0.2)] focus-visible:ring-2 focus-visible:ring-brand",
        compact ? "p-3" : "p-3.5",
        bucket === "overdue" ? "border-brand/40 bg-[color-mix(in_srgb,var(--brand)_4%,var(--surface))]" : "border-line",
        !pending && "opacity-70",
      )}
    >
      <div className="flex w-[74px] shrink-0 flex-col items-start">
        <span
          className={cn(
            "whitespace-nowrap text-[14px] font-semibold tabular-nums leading-tight",
            bucket === "overdue" ? "text-brand" : "text-fg",
          )}
        >
          {fmtTime(due)}
        </span>
        {(showDate || bucket === "overdue" || bucket === "upcoming") && (
          <span className="text-[11px] text-fg-3">{relativeDay(due, now)}</span>
        )}
        {f.snoozedUntil && pending && (
          <span className="mt-0.5 text-[10px] font-medium uppercase tracking-wide text-warning">Snoozed</span>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-2">
          <p className={cn("flex-1 text-sm font-medium leading-snug", !pending && "line-through decoration-fg-3/60")}>
            {f.title}
          </p>
          {bucket === "overdue" && (
            <span className="shrink-0 rounded-full bg-brand px-2 text-[11px] font-semibold leading-5 text-white">
              Missed
            </span>
          )}
          {f.status === "done" && (
            <span className="shrink-0 rounded-full bg-success-soft px-2 text-[11px] font-semibold leading-5 text-success">
              Done
            </span>
          )}
          {f.status === "cancelled" && (
            <span className="shrink-0 rounded-full bg-hover px-2 text-[11px] font-semibold leading-5 text-fg-3">
              Cancelled
            </span>
          )}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-fg-2">
          {related && (
            <span className="inline-flex items-center gap-1">
              <Avatar user={related} size={18} /> {related.name}
            </span>
          )}
          {!related && f.relatedPersonName && (
            <span className="inline-flex items-center gap-1">
              <User className="size-3.5" /> {f.relatedPersonName}
            </span>
          )}
          {f.clientName && (
            <span className="inline-flex items-center gap-1">
              <Building className="size-3.5" /> {f.clientName}
            </span>
          )}
          {task && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                openTask(task.id);
              }}
              className="inline-flex max-w-[220px] items-center gap-1 truncate hover:text-fg hover:underline"
            >
              <ListTodo className="size-3.5 shrink-0" /> <span className="truncate">{task.title}</span>
            </button>
          )}
          {query && isSuperAdmin(me) && (
            <span className="inline-flex items-center gap-1">
              <MessageSquareLock className="size-3.5" /> {query.code}
            </span>
          )}
          {project && (
            <span className="inline-flex items-center gap-1">
              <FolderKanban className="size-3.5" /> {project.name}
            </span>
          )}
          {f.recurrence && <Repeat className="size-3.5" aria-label="Recurring" />}
          {f.visibility === "private" && (
            <Tooltip content="Private follow-up">
              <Lock className="size-3.5 text-fg-3" aria-label="Private" />
            </Tooltip>
          )}
          {!compact && <PriorityBadge priority={f.priority} className={cn("h-5", f.priority === "low" && "hidden")} />}
          {compact && f.priority !== "medium" && (
            <span className={cn("rounded-full px-1.5 text-[11px] font-medium", PRIORITY[f.priority].className)}>
              {PRIORITY[f.priority].label}
            </span>
          )}
          {f.status === "done" && f.completedAt && (
            <span className="text-fg-3">completed {timeAgo(f.completedAt, now)}</span>
          )}
        </div>
        {canManage && (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
            {pending ? (
              <>
                <button
                  onClick={() => {
                    complete(f.id);
                    toast.success("Follow-up completed", { description: f.title });
                  }}
                  className="inline-flex h-8 items-center gap-1 rounded-[9px] bg-ink px-2.5 text-xs font-medium text-ink-fg hover:opacity-90"
                >
                  <Check className="size-3.5" /> Complete
                </button>
                <SnoozeMenu f={f} />
                <Tooltip content="Reschedule" disabled={!compact}>
                  <button
                    onClick={() => setReschedule(f.id)}
                    aria-label="Reschedule"
                    className="inline-flex h-8 items-center gap-1 rounded-[9px] border border-line bg-surface px-2.5 text-xs font-medium text-fg-2 hover:bg-hover hover:text-fg"
                  >
                    <CalendarClock className="size-3.5" /> {!compact && "Reschedule"}
                  </button>
                </Tooltip>
                {!compact && (
                  <button
                    onClick={() => openFollowUp(f.id)}
                    className="inline-flex h-8 items-center gap-1 rounded-[9px] px-2 text-xs font-medium text-fg-2 hover:bg-hover hover:text-fg"
                  >
                    <Eye className="size-3.5" /> Details
                  </button>
                )}
              </>
            ) : (
              <button
                onClick={() => reopen(f.id)}
                className="inline-flex h-8 items-center gap-1 rounded-[9px] px-2 text-xs font-medium text-fg-2 hover:bg-hover hover:text-fg"
              >
                <RotateCcw className="size-3.5" /> Reopen
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
