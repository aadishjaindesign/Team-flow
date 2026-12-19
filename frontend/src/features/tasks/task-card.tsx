"use client";

import { Lock, MessageCircle, Paperclip, Repeat, SquareCheckBig, Timer, Flame } from "@/components/ui/icons";
import { memo } from "react";
import { AvatarGroup, SegmentedProgress } from "@/components/ui/display";
import { Tooltip } from "@/components/ui/overlay";
import { usePendingCount, useUsersMap } from "@/hooks/use-data";
import { PASTEL_CLASS } from "@shared/constants";
import { isTaskOverdue, taskProgress } from "@shared/domain";
import { cn } from "@/lib/utils";
import { isSuperAdmin } from "@shared/permissions";
import { useAppStore, useCurrentUser } from "@/stores/app-store";
import { useUI } from "@/stores/ui-store";
import type { Task } from "@shared/types";
import { CategoryLabel, DueLabel, PriorityBadge, StatusBadge, taskColor } from "./indicators";
import { TaskActionsMenu } from "./task-actions-menu";

function TaskCardImpl({
  task,
  now,
  dragging,
  showStatus,
}: {
  task: Task;
  now: Date;
  dragging?: boolean;
  showStatus?: boolean;
}) {
  const users = useUsersMap();
  const me = useCurrentUser();
  const org = useAppStore((s) => s.orgSettings);
  const followUpCount = usePendingCount(task.id);
  const openTask = useUI((s) => s.openTask);
  const color = taskColor(task, org);
  const overdue = isTaskOverdue(task, now);
  const progress = taskProgress(task);
  const done = task.checklist.filter((c) => c.done).length;
  const image = task.attachments.find((a) => a.dataUrl && a.mime.startsWith("image/"));
  const urgent = task.priority === "urgent" && task.status !== "completed";

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => openTask(task.id)}
      onKeyDown={(e) => {
        if (e.key === "Enter") openTask(task.id);
      }}
      aria-label={`${task.title}${overdue ? ", overdue" : ""}`}
      className={cn(
        PASTEL_CLASS[color],
        "group relative flex flex-col gap-2.5 rounded-[16px] bg-[var(--pastel-bg)] p-3.5 text-left outline-none transition-[box-shadow,transform] duration-150",
        "hover:shadow-[0_4px_14px_-6px_rgba(24,24,27,0.18)] focus-visible:ring-2 focus-visible:ring-brand",
        overdue && "ring-[1.5px] ring-brand/70",
        dragging && "rotate-[1.5deg] shadow-pop",
        task.status === "completed" && "opacity-80",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <CategoryLabel task={task} org={org} />
          {overdue && (
            <span className="inline-flex h-6 items-center rounded-full bg-brand px-2 text-[11px] font-semibold text-white">
              Overdue
            </span>
          )}
          {urgent && !overdue && (
            <span className="inline-flex h-6 items-center gap-0.5 rounded-full bg-brand-soft px-2 text-[11px] font-semibold text-brand">
              <Flame className="size-3" /> Urgent
            </span>
          )}
          {task.resolutionForQueryId && isSuperAdmin(me) && (
            <Tooltip content="Confidential resolution task linked to a private query (visible only to you)">
              <span className="inline-flex size-6 items-center justify-center rounded-full bg-ink text-ink-fg">
                <Lock className="size-3" />
              </span>
            </Tooltip>
          )}
        </div>
        <TaskActionsMenu task={task} className="-mr-1 -mt-0.5 opacity-70 group-hover:opacity-100" />
      </div>

      <div>
        <h3
          className={cn(
            "text-[15px] font-medium leading-snug text-fg",
            task.status === "completed" && "line-through decoration-fg-3/50",
          )}
        >
          {task.title}
        </h3>
        {task.description && (
          <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-fg-2">{task.description}</p>
        )}
      </div>

      {image && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={image.dataUrl}
          alt={image.name}
          className="aspect-[16/9] w-full rounded-[12px] object-cover"
          loading="lazy"
        />
      )}

      {showStatus && <StatusBadge status={task.status} className="self-start bg-surface/70" />}

      {(task.checklist.length > 0 || task.manualProgress !== undefined || task.status === "completed") && (
        <SegmentedProgress value={progress} tone={task.status === "completed" ? "success" : "ink"} />
      )}

      <div className="flex items-center justify-between gap-2 pt-0.5">
        <AvatarGroup users={task.assigneeIds.map((id) => users[id])} size={24} />
        <div className="flex items-center gap-2.5 text-xs text-fg-2">
          {task.checklist.length > 0 && (
            <span className="inline-flex items-center gap-1 tabular-nums" title="Checklist">
              <SquareCheckBig className="size-3.5" /> {done}/{task.checklist.length}
            </span>
          )}
          {task.comments.length > 0 && (
            <span className="inline-flex items-center gap-1 tabular-nums" title="Comments">
              <MessageCircle className="size-3.5" /> {task.comments.length}
            </span>
          )}
          {task.attachments.length > 0 && (
            <span className="inline-flex items-center gap-1 tabular-nums" title="Attachments">
              <Paperclip className="size-3.5" /> {task.attachments.length}
            </span>
          )}
          {followUpCount > 0 && (
            <span className="inline-flex items-center gap-1 tabular-nums text-brand" title="Pending follow-ups">
              <Timer className="size-3.5" /> {followUpCount}
            </span>
          )}
          {task.recurrence && <Repeat className="size-3.5" aria-label="Recurring" />}
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-[color-mix(in_srgb,var(--fg)_8%,transparent)] pt-2">
        <DueLabel task={task} now={now} />
        <PriorityBadge priority={task.priority} iconOnly className="size-5 bg-surface/60" />
      </div>
    </div>
  );
}

export const TaskCard = memo(TaskCardImpl);
