"use client";

import {
  Archive,
  ArrowRightLeft,
  Copy,
  Flag,
  MoreHorizontal,
  Pencil,
  PlayCircle,
  Send,
  Timer,
  Trash2,
  ExternalLink,
} from "@/components/ui/icons";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/overlay";
import { PRIORITY, TASK_STATUS, TASK_STATUS_ORDER } from "@shared/constants";
import { canStartTimer, isTerminal } from "@shared/domain";
import { cn } from "@/lib/utils";
import {
  canDeleteTask,
  canEditTask,
  canUpdateTaskProgress,
  hasPermission,
  isStatusLockedForReview,
} from "@shared/permissions";
import { useAppStore, useCurrentUser } from "@/stores/app-store";
import { useUI } from "@/stores/ui-store";
import type { Priority, Task, TaskStatus } from "@shared/types";
import { useTaskActions } from "./use-task-actions";

export function TaskActionsMenu({
  task,
  className,
  align = "end",
}: {
  task: Task;
  className?: string;
  align?: "start" | "end";
}) {
  const me = useCurrentUser();
  const actions = useTaskActions();
  const updateTask = useAppStore((s) => s.updateTask);
  const { openTask, openTaskForm, openFollowUpForm, setSubmitWork } = useUI.getState();
  const canEdit = canEditTask(me, task);
  const canProgress = canUpdateTaskProgress(me, task);
  const isAssignee = task.assigneeIds.includes(me.id);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
          className={cn(
            "flex size-7 items-center justify-center rounded-lg text-fg-3 transition-colors hover:bg-[color-mix(in_srgb,var(--fg)_8%,transparent)] hover:text-fg",
            className,
          )}
          aria-label={`Actions for ${task.title}`}
        >
          <MoreHorizontal className="size-[18px]" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align={align} onClick={(e) => e.stopPropagation()} className="w-56">
        <DropdownMenuItem onSelect={() => openTask(task.id)}>
          <ExternalLink /> Open details
        </DropdownMenuItem>
        {canEdit && (
          <DropdownMenuItem onSelect={() => openTaskForm({ editId: task.id })}>
            <Pencil /> Edit task
          </DropdownMenuItem>
        )}
        {canProgress && !isStatusLockedForReview(me, task) && (
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <ArrowRightLeft /> Change status
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="w-56">
              <DropdownMenuRadioGroup
                value={task.status}
                onValueChange={(v) => actions.changeStatus(task, v as TaskStatus)}
              >
                {TASK_STATUS_ORDER.map((s) => (
                  <DropdownMenuRadioItem key={s} value={s}>
                    <span className={cn("size-2 rounded-full", TASK_STATUS[s].dot)} />
                    {TASK_STATUS[s].label}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        )}
        {canEdit && (
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <Flag /> Priority
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              <DropdownMenuRadioGroup
                value={task.priority}
                onValueChange={(v) => updateTask(task.id, { priority: v as Priority })}
              >
                {(Object.keys(PRIORITY) as Priority[]).map((p) => (
                  <DropdownMenuRadioItem key={p} value={p}>
                    {PRIORITY[p].label}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        )}
        {isAssignee && !isTerminal(task.status) && (
          <>
            <DropdownMenuSeparator />
            {canStartTimer(task) && (
              <DropdownMenuItem onSelect={() => actions.startTimer(task)}>
                <PlayCircle /> Start timer
              </DropdownMenuItem>
            )}
            {task.status !== "submitted" && (
              <DropdownMenuItem onSelect={() => setSubmitWork(task.id)}>
                <Send /> Submit work
              </DropdownMenuItem>
            )}
          </>
        )}
        {hasPermission(me, "followup.create") && (
          <DropdownMenuItem
            onSelect={() =>
              openFollowUpForm({
                initial: {
                  taskId: task.id,
                  title: `Check: ${task.title}`,
                  relatedUserId: task.assigneeIds[0],
                  workspaceId: task.workspaceId,
                },
              })
            }
          >
            <Timer /> Add follow-up
          </DropdownMenuItem>
        )}
        {canEdit && (
          <>
            <DropdownMenuSeparator />
            {!task.resolutionForQueryId && (
              <DropdownMenuItem onSelect={() => actions.duplicateTask(task)}>
                <Copy /> Duplicate
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onSelect={() => actions.archiveTask(task)}>
              <Archive /> {task.archived ? "Restore" : "Archive"}
            </DropdownMenuItem>
          </>
        )}
        {canDeleteTask(me, task) && (
          <DropdownMenuItem destructive onSelect={() => actions.deleteTask(task)}>
            <Trash2 /> Delete
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
