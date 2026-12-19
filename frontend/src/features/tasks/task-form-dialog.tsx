"use client";

import { Button } from "@/components/ui/button";
import { DateTimeField } from "@/components/ui/date-time";
import { Field, Input } from "@/components/ui/form";
import { ChevronDown, Lock } from "@/components/ui/icons";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/overlay";
import { cn } from "@/lib/utils";
import { useUI } from "@/stores/ui-store";
import { PRIORITY } from "@shared/constants";
import type { Priority } from "@shared/types";
import { Controller } from "react-hook-form";
import { AssigneePicker } from "./assignee-picker";

import { AdvancedFields } from "./advanced-fields";
import { useTaskForm } from "./use-task-form";

export function TaskFormDialog() {
  const state = useUI((s) => s.taskForm);
  const close = useUI((s) => s.closeTaskForm);
  return (
    <Dialog open={state.open} onOpenChange={(o) => !o && close()}>
      {state.open && <TaskFormInner />}
    </Dialog>
  );
}

function TaskFormInner() {
  const {
    form,
    close,
    editing,
    resolutionId,
    resolutionQuery,
    showAdvanced,
    setShowAdvanced,
    saving,
    uploading,
    candidates,
    onSubmit,
    title,
    advanced,
  } = useTaskForm();
  const { register, control, handleSubmit, formState } = form;
  return (
    <DialogContent size="lg" aria-describedby={undefined}>
      <form onSubmit={handleSubmit(onSubmit)} className="flex min-h-0 flex-1 flex-col" noValidate>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {!editing && !resolutionId && (
            <DialogDescription>Only the essentials are needed — everything else is optional.</DialogDescription>
          )}
        </DialogHeader>
        <DialogBody inert={saving} className="flex flex-col gap-4">
          {resolutionId && (
            <div className="flex gap-3 rounded-[12px] border border-line bg-surface-2 p-3 text-[13px] text-fg-2">
              <Lock className="mt-0.5 size-4 shrink-0 text-fg" />
              <p>
                The assignee will receive only these task instructions. The original query
                {resolutionQuery ? ` (${resolutionQuery.code})` : ""}, the employee&apos;s identity and the private
                conversation stay confidential. You can track this task from inside the query.
              </p>
            </div>
          )}

          <Field label="Task title" htmlFor="task-title" error={formState.errors.title?.message} required>
            <Input
              id="task-title"
              autoFocus
              placeholder="e.g. Design admission campaign poster"
              {...register("title")}
              aria-invalid={!!formState.errors.title}
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Assign to" htmlFor="task-assignees" error={formState.errors.assigneeIds?.message} required>
              <Controller
                control={control}
                name="assigneeIds"
                render={({ field }) => (
                  <AssigneePicker
                    id="task-assignees"
                    users={candidates}
                    value={field.value}
                    onChange={field.onChange}
                    invalid={!!formState.errors.assigneeIds}
                  />
                )}
              />
            </Field>
            <Field label="Deadline" error={formState.errors.dueAt?.message} required>
              <Controller
                control={control}
                name="dueAt"
                render={({ field }) => (
                  <DateTimeField
                    idPrefix="task-due"
                    value={field.value}
                    onChange={field.onChange}
                    invalid={!!formState.errors.dueAt}
                  />
                )}
              />
            </Field>
          </div>

          <Field label="Priority">
            <Controller
              control={control}
              name="priority"
              render={({ field }) => (
                <div className="grid grid-cols-4 gap-1.5" role="radiogroup" aria-label="Priority">
                  {(["low", "medium", "high", "urgent"] as Priority[]).map((p) => (
                    <button
                      type="button"
                      role="radio"
                      aria-checked={field.value === p}
                      key={p}
                      onClick={() => field.onChange(p)}
                      className={cn(
                        "h-10 rounded-[10px] border text-[13px] font-medium transition-colors",
                        field.value === p
                          ? cn(PRIORITY[p].className, "border-current")
                          : "border-line text-fg-2 hover:bg-hover",
                      )}
                    >
                      {PRIORITY[p].label}
                    </button>
                  ))}
                </div>
              )}
            />
          </Field>

          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="flex items-center gap-1.5 self-start text-[13px] font-medium text-fg-2 hover:text-fg"
            aria-expanded={showAdvanced}
          >
            <ChevronDown className={cn("size-4 transition-transform", showAdvanced && "rotate-180")} />
            Advanced options
          </button>

          {showAdvanced && <AdvancedFields model={advanced} />}
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={close} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={saving || formState.isSubmitting || uploading}>
            {saving
              ? "Saving…"
              : uploading
                ? "Uploading…"
                : editing
                  ? "Save changes"
                  : resolutionId
                    ? "Create resolution task"
                    : "Create task"}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
