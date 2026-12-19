"use client";

import { useCallback } from "react";
import { toast } from "sonner";
import { TASK_STATUS } from "@shared/constants";
import { checkTransition } from "@shared/domain";
import { canDeleteTask, canManageFollowUp, canReviewTask, canUpdateTaskProgress } from "@shared/permissions";
import { useAppStore, useCurrentUser } from "@/stores/app-store";
import { useUI } from "@/stores/ui-store";
import type { Task, TaskStatus } from "@shared/types";

/**
 * Central place for task status changes so every entry point (Kanban drag,
 * list menus, drawer, keyboard) follows the same approval rules.
 */
export function useTaskActions() {
  const me = useCurrentUser();
  const setTaskStatus = useAppStore((s) => s.setTaskStatus);
  const cancelFollowUpsForTask = useAppStore((s) => s.cancelFollowUpsForTask);
  const deleteTaskAction = useAppStore((s) => s.deleteTask);
  const duplicateTaskAction = useAppStore((s) => s.duplicateTask);
  const toggleArchive = useAppStore((s) => s.toggleArchiveTask);
  const startTimerAction = useAppStore((s) => s.startTimer);
  const ui = useUI.getState;

  const changeStatus = useCallback(
    (task: Task, to: TaskStatus): boolean => {
      if (!canUpdateTaskProgress(me, task)) {
        toast.error("You can't change this task's status.");
        return false;
      }
      const check = checkTransition(task, to, {
        canReview: canReviewTask(me, task),
        isAssignee: task.assigneeIds.includes(me.id),
      });
      if (!check.ok) {
        if (check.needs === "submission") ui().setSubmitWork(task.id);
        else if (check.needs === "approval") ui().setReviewTask(task.id);
        else toast.error(check.reason);
        return false;
      }
      setTaskStatus(task.id, to);
      toast.success(`Moved to ${TASK_STATUS[to].label}`, { description: task.title });

      if (to === "completed") {
        const pending = useAppStore
          .getState()
          .followUps.filter((f) => f.taskId === task.id && f.status === "pending" && canManageFollowUp(me, f));
        if (pending.length) {
          ui().askConfirm({
            title: "Keep the remaining follow-ups?",
            description: `This task has ${pending.length} pending follow-up${pending.length > 1 ? "s" : ""}. You can keep them or cancel them now.`,
            confirmLabel: "Cancel follow-ups",
            cancelLabel: "Keep them",
            onConfirm: () => {
              cancelFollowUpsForTask(task.id);
              toast.success("Remaining follow-ups cancelled");
            },
          });
        }
      }
      return true;
    },
    [me, setTaskStatus, cancelFollowUpsForTask, ui],
  );

  const deleteTask = useCallback(
    (task: Task) => {
      if (!canDeleteTask(me, task)) return toast.error("You don't have permission to delete this task.");
      ui().askConfirm({
        title: "Delete this task?",
        description: `“${task.title}” and its checklist, comments and time entries will be permanently removed.`,
        confirmLabel: "Delete task",
        tone: "danger",
        onConfirm: () => {
          deleteTaskAction(task.id);
          ui().openTask(undefined);
          toast.success("Task deleted");
        },
      });
    },
    [me, deleteTaskAction, ui],
  );

  const duplicateTask = useCallback(
    (task: Task) => {
      const id = duplicateTaskAction(task.id);
      if (id) toast.success("Task duplicated", { action: { label: "Open", onClick: () => ui().openTask(id) } });
    },
    [duplicateTaskAction, ui],
  );

  const archiveTask = useCallback(
    (task: Task) => {
      toggleArchive(task.id);
      toast.success(task.archived ? "Task restored" : "Task archived");
    },
    [toggleArchive],
  );

  const startTimer = useCallback(
    (task: Task) => {
      const { stoppedTaskId } = startTimerAction(task.id);
      const stopped = stoppedTaskId ? useAppStore.getState().tasks.find((t) => t.id === stoppedTaskId) : undefined;
      toast.success("Timer started", {
        description: stopped ? `Stopped the timer on “${stopped.title}” — only one timer runs at a time.` : task.title,
      });
    },
    [startTimerAction],
  );

  return { changeStatus, deleteTask, duplicateTask, archiveTask, startTimer };
}
