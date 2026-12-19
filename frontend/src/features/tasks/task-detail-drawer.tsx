"use client";

import { uploadFiles } from "@/api/client";
import { fileUrl } from "@/lib/portal";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/controls";
import { ReminderSelector } from "@/components/ui/date-time";
import { EmptyState, SegmentedProgress } from "@/components/ui/display";
import { Input } from "@/components/ui/form";
import {
  AlertCircle,
  ArrowLeft,
  Bell,
  CheckCircle2,
  ClipboardCheck,
  Lock,
  MessageSquareLock,
  Paperclip,
  Pencil,
  Plus,
  RotateCcw,
  Send,
  Timer,
  Trash2,
  X,
} from "@/components/ui/icons";
import { Dialog, SheetContent, Tooltip } from "@/components/ui/overlay";
import { FollowUpCard } from "@/features/follow-ups/follow-up-card";
import { useNow, useUsersMap, useVisibleFollowUps } from "@/hooks/use-data";
import { cn } from "@/lib/utils";
import { useAppStore, useCurrentUser } from "@/stores/app-store";
import { useUI } from "@/stores/ui-store";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { fmtRelativeDateTime } from "@shared/dates";
import { isTaskOverdue, isTerminal, taskProgress } from "@shared/domain";
import {
  canEditTask,
  canReviewTask,
  canUpdateTaskProgress,
  canViewTask,
  hasPermission,
  isSuperAdmin,
} from "@shared/permissions";
import type { Task } from "@shared/types";
import { PanelLink as Link } from "@/lib/panel-navigation";
import { useRef, useState } from "react";
import { CategoryLabel } from "./indicators";
import { TaskActionsMenu } from "./task-actions-menu";
import { TimeTracker } from "./time-tracker";

import { TaskActivity } from "./task-activity";
import { TaskMetadata } from "./task-metadata";
export function TaskDetailDrawer() {
  const openTaskId = useUI((s) => s.openTaskId);
  const openTask = useUI((s) => s.openTask);
  const me = useCurrentUser();
  const task = useAppStore((s) => s.tasks.find((t) => t.id === openTaskId));
  const visible = task ? canViewTask(me, task) : false;
  return (
    <Dialog open={!!openTaskId} onOpenChange={(o) => !o && openTask(undefined)}>
      <SheetContent aria-describedby={undefined}>
        {task && visible ? (
          <TaskDetail task={task} />
        ) : (
          <>
            <DialogPrimitive.Title className="sr-only">Task unavailable</DialogPrimitive.Title>
            <div className="flex flex-1 items-center justify-center p-6">
              <EmptyState
                icon={Lock}
                title="This task isn't available"
                description="It may have been deleted, or you don't have access to it."
                action={<Button onClick={() => openTask(undefined)}>Close</Button>}
              />
            </div>
          </>
        )}
      </SheetContent>
    </Dialog>
  );
}

function Section({
  title,
  icon: Icon,
  children,
  action,
}: {
  title: string;
  icon?: typeof Bell;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-[13px] font-medium text-fg-2">
          {Icon && <Icon className="size-4" />}
          {title}
        </h3>
        {action}
      </div>
      {children}
    </section>
  );
}

function TaskDetail({ task }: { task: Task }) {
  const me = useCurrentUser();
  const users = useUsersMap();
  const org = useAppStore((s) => s.orgSettings);
  const store = useAppStore.getState;
  const ui = useUI.getState;
  const now = useNow(30_000);
  const followUps = useVisibleFollowUps().filter((f) => f.taskId === task.id);
  const canEdit = canEditTask(me, task);
  const canProgress = canUpdateTaskProgress(me, task);
  const canReview = canReviewTask(me, task);
  const isAssignee = task.assigneeIds.includes(me.id);
  const overdue = isTaskOverdue(task, now);
  const progress = taskProgress(task);
  const [newItem, setNewItem] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const linkedQuery = useAppStore((s) =>
    task.resolutionForQueryId ? s.queries.find((q) => q.id === task.resolutionForQueryId) : undefined,
  );
  const lastApproval = task.approvals.at(-1);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Header */}
      <div className="flex items-center gap-2 border-b border-line px-4 py-3 sm:px-5">
        <button
          onClick={() => ui().openTask(undefined)}
          className="rounded-lg p-1.5 text-fg-2 hover:bg-hover lg:hidden"
          aria-label="Back"
        >
          <ArrowLeft className="size-5" />
        </button>
        <CategoryLabel task={task} org={org} />
        {overdue && (
          <span className="inline-flex h-6 items-center gap-1 rounded-full bg-brand px-2 text-[11px] font-semibold text-white">
            <AlertCircle className="size-3" /> Overdue
          </span>
        )}
        <div className="flex-1" />
        {canEdit && (
          <Tooltip content="Edit task">
            <button
              onClick={() => ui().openTaskForm({ editId: task.id })}
              className="rounded-lg p-1.5 text-fg-2 hover:bg-hover"
              aria-label="Edit task"
            >
              <Pencil className="size-[18px]" />
            </button>
          </Tooltip>
        )}
        <TaskActionsMenu task={task} />
        <DialogPrimitive.Close className="hidden rounded-lg p-1.5 text-fg-2 hover:bg-hover lg:block" aria-label="Close">
          <X className="size-5" />
        </DialogPrimitive.Close>
      </div>

      <div className="scrollbar-thin flex-1 overflow-y-auto px-4 pb-8 pt-4 sm:px-5">
        <DialogPrimitive.Title className="text-xl font-medium leading-snug tracking-[-0.01em]">
          {task.title}
        </DialogPrimitive.Title>
        {task.description && (
          <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-fg-2">{task.description}</p>
        )}

        {/* Confidential link — Super Admin only */}
        {linkedQuery && isSuperAdmin(me) && (
          <Link
            href={`/help-desk?q=${linkedQuery.id}`}
            onClick={() => ui().openTask(undefined)}
            className="mt-4 flex items-center gap-3 rounded-[12px] bg-ink p-3 text-ink-fg transition-opacity hover:opacity-90"
          >
            <MessageSquareLock className="size-5 shrink-0" />
            <span className="min-w-0 flex-1 text-[13px]">
              <span className="block font-medium">Confidential resolution task · {linkedQuery.code}</span>
              <span className="block truncate opacity-75">Linked to a private query. Only you can see this link.</span>
            </span>
          </Link>
        )}

        {/* Workflow banners */}
        {task.status === "submitted" && canReview && (
          <div className="mt-4 flex flex-col gap-3 rounded-[14px] border border-[#7c3aed]/25 bg-[#f6f2ff] p-3.5 dark:bg-[#7c3aed]/12">
            <div className="flex items-center gap-2 text-[13px] font-medium text-[#6d28d9] dark:text-[#c4b5fd]">
              <ClipboardCheck className="size-4" /> Waiting for your review
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="primary" onClick={() => ui().setReviewTask(task.id)}>
                <CheckCircle2 /> Review & approve
              </Button>
              <Button size="sm" variant="secondary" onClick={() => ui().setReviewTask(task.id)}>
                <RotateCcw /> Request revision
              </Button>
            </div>
          </div>
        )}
        {task.status === "submitted" && !canReview && isAssignee && (
          <p className="mt-4 rounded-[12px] bg-hover p-3 text-[13px] text-fg-2">
            Submitted for review. You&apos;ll be notified when it&apos;s approved or needs changes.
          </p>
        )}
        {task.status === "revision" && lastApproval?.decision === "revision" && (
          <div className="mt-4 rounded-[14px] border border-warning/30 bg-warning-soft p-3.5">
            <p className="flex items-center gap-2 text-[13px] font-medium text-warning">
              <RotateCcw className="size-4" /> Revision requested by {users[lastApproval.reviewerId]?.name}
            </p>
            {lastApproval.feedback && <p className="mt-1.5 text-[13px] text-fg">{lastApproval.feedback}</p>}
            {lastApproval.revisionDueAt && (
              <p className="mt-1 text-xs text-fg-2">Revision due {fmtRelativeDateTime(lastApproval.revisionDueAt)}</p>
            )}
          </div>
        )}
        {isAssignee && !isTerminal(task.status) && task.status !== "submitted" && (
          <Button className="mt-4 w-full sm:w-auto" variant="dark" onClick={() => ui().setSubmitWork(task.id)}>
            <Send /> {task.submissions.length ? "Resubmit work" : "Submit work"}
          </Button>
        )}

        <TaskMetadata task={task} now={now} />
        <div className="mt-6 flex flex-col gap-7">
          {/* Checklist & progress */}
          <Section
            title={
              task.checklist.length
                ? `Checklist · ${task.checklist.filter((c) => c.done).length}/${task.checklist.length}`
                : "Progress"
            }
          >
            <SegmentedProgress value={progress} segments={14} tone={task.status === "completed" ? "success" : "ink"} />
            {task.checklist.length === 0 && canProgress && !isTerminal(task.status) && (
              <label className="flex items-center gap-3 text-xs text-fg-2">
                Manual progress
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={10}
                  value={task.manualProgress ?? 0}
                  onChange={(e) => store().setManualProgress(task.id, Number(e.target.value))}
                  className="flex-1 accent-[var(--brand)]"
                  aria-label="Manual progress"
                />
              </label>
            )}
            <ul className="flex flex-col gap-1">
              {task.checklist.map((c) => (
                <li key={c.id} className="group flex items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-hover">
                  <Checkbox
                    checked={c.done}
                    disabled={!canProgress}
                    onCheckedChange={() => store().toggleChecklistItem(task.id, c.id)}
                    aria-label={c.text}
                  />
                  <span className={cn("flex-1 text-sm", c.done && "text-fg-3 line-through")}>{c.text}</span>
                  {canEdit && (
                    <button
                      onClick={() => store().removeChecklistItem(task.id, c.id)}
                      className="text-fg-3 opacity-0 hover:text-error group-hover:opacity-100"
                      aria-label={`Remove ${c.text}`}
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
            {canProgress && (
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newItem.trim()) return;
                  store().addChecklistItem(task.id, newItem);
                  setNewItem("");
                }}
              >
                <Input
                  value={newItem}
                  onChange={(e) => setNewItem(e.target.value)}
                  placeholder="Add checklist item"
                  className="h-9 text-[13px]"
                />
                <Button type="submit" size="sm" variant="secondary" className="h-9">
                  <Plus /> Add
                </Button>
              </form>
            )}
          </Section>

          <Section title="Time tracking" icon={Timer}>
            <TimeTracker task={task} />
          </Section>

          <Section
            title={`Attachments${task.attachments.length ? ` · ${task.attachments.length}` : ""}`}
            icon={Paperclip}
            action={
              canProgress && (
                <>
                  <input
                    ref={fileRef}
                    type="file"
                    hidden
                    multiple
                    onChange={async (e) => {
                      for (const file of await uploadFiles(e.target.files)) store().addTaskAttachment(task.id, file);
                      e.target.value = "";
                    }}
                  />
                  <Button size="sm" variant="ghost" onClick={() => fileRef.current?.click()}>
                    <Plus /> Add
                  </Button>
                </>
              )
            }
          >
            {task.attachments.length === 0 ? (
              <p className="text-[13px] text-fg-3">No attachments.</p>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {task.attachments.map((a) => (
                  <div key={a.id} className="group relative overflow-hidden rounded-[12px] border border-line">
                    {a.dataUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={fileUrl(a.dataUrl)} alt={a.name} className="aspect-video w-full object-cover" />
                    ) : (
                      <div className="flex aspect-video items-center justify-center bg-surface-2">
                        <Paperclip className="size-6 text-fg-3" />
                      </div>
                    )}
                    <div className="flex items-center gap-2 px-2.5 py-2">
                      <a href={fileUrl(a.downloadUrl)} download className="flex-1 truncate text-xs hover:underline">
                        {a.name}
                      </a>
                      <span className="text-[11px] text-fg-3">{Math.max(1, Math.round(a.size / 1024))} KB</span>
                      {canEdit && (
                        <button
                          onClick={() => store().removeTaskAttachment(task.id, a.id)}
                          aria-label={`Remove ${a.name}`}
                          className="text-fg-3 hover:text-error"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Section>

          <Section
            title={`Follow-ups${followUps.length ? ` · ${followUps.length}` : ""}`}
            icon={Timer}
            action={
              hasPermission(me, "followup.create") && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    ui().openFollowUpForm({
                      initial: {
                        taskId: task.id,
                        title: `Check: ${task.title}`,
                        relatedUserId: task.assigneeIds[0],
                        workspaceId: task.workspaceId,
                      },
                    })
                  }
                >
                  <Plus /> Add
                </Button>
              )
            }
          >
            {followUps.length === 0 ? (
              <p className="text-[13px] text-fg-3">No follow-ups scheduled.</p>
            ) : (
              <div className="flex flex-col gap-2">
                {[...followUps]
                  .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt))
                  .map((f) => (
                    <FollowUpCard key={f.id} f={f} now={now} compact />
                  ))}
              </div>
            )}
          </Section>

          <Section title="Reminders" icon={Bell}>
            {canEdit ? (
              <ReminderSelector
                value={task.reminders}
                onChange={(r) => store().updateTask(task.id, { reminders: r })}
              />
            ) : (
              <p className="text-[13px] text-fg-2">
                {task.reminders.offsets.length
                  ? `${task.reminders.offsets.length} reminder(s) before the deadline`
                  : "No reminders"}
              </p>
            )}
          </Section>

          <TaskActivity key={task.id} task={task} now={now} />
        </div>
      </div>
    </div>
  );
}
