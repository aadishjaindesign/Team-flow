"use client";
import { PRIORITIES } from "@shared/types";

import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/controls";
import { DateTimeField, ReminderSelector } from "@/components/ui/date-time";
import { Avatar } from "@/components/ui/display";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { ChevronDown } from "@/components/ui/icons";
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/overlay";
import { useScopedUsers, useVisibleProjects, useVisibleQueries, useVisibleTasks } from "@/hooks/use-data";
import { cn } from "@/lib/utils";
import { useAppStore, useCurrentUser, useSaveAction, useUserSettings } from "@/stores/app-store";
import { useUI } from "@/stores/ui-store";
import { zodResolver } from "@hookform/resolvers/zod";
import { PRIORITY } from "@shared/constants";
import { dayKey, fmtRelativeDateTime, shiftKey, timeKey, zonedToISO } from "@shared/dates";
import { hasPermission, isSuperAdmin } from "@shared/permissions";
import type { FollowUp, Priority, RecurrenceFrequency, ReminderConfig } from "@shared/types";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

const schema = z.object({
  title: z.string().trim().min(2, "Add a short title"),
  relatedUserId: z.string().optional(),
  relatedPersonName: z.string().optional(),
  scheduledAt: z.string().min(1, "Choose the date and time"),
  priority: z.enum(PRIORITIES),
  description: z.string().optional(),
  taskId: z.string().optional(),
  queryId: z.string().optional(),
  projectId: z.string().optional(),
  clientName: z.string().optional(),
  ownerId: z.string().optional(),
  recurrence: z.string(),
  shared: z.boolean(),
});
type Values = z.infer<typeof schema>;

function nextRoundHour() {
  const d = new Date(Date.now() + 60 * 60_000);
  const key = dayKey(d);
  const h = Number(timeKey(d).slice(0, 2));
  return h >= 21 ? zonedToISO(shiftKey(key, 1), "10:00") : zonedToISO(key, `${String(h).padStart(2, "0")}:00`);
}

export function FollowUpFormDialog() {
  const state = useUI((s) => s.followUpForm);
  const close = useUI((s) => s.closeFollowUpForm);
  return (
    <Dialog open={state.open} onOpenChange={(o) => !o && close()}>
      {state.open && <FollowUpFormInner />}
    </Dialog>
  );
}

function FollowUpFormInner() {
  const state = useUI((s) => s.followUpForm);
  const close = useUI((s) => s.closeFollowUpForm);
  const me = useCurrentUser();
  const settings = useUserSettings();
  const { timezone, timeFormat } = useAppStore((s) => s.orgSettings);
  const scope = useAppStore((s) => s.workspace);
  const people = useScopedUsers().filter((u) => u.status === "active");
  const tasks = useVisibleTasks();
  const projects = useVisibleProjects();
  const queries = useVisibleQueries();
  const { save, saving } = useSaveAction();
  const createFollowUp = useAppStore((s) => s.createFollowUp);
  const updateFollowUp = useAppStore((s) => s.updateFollowUp);
  const editing = useAppStore((s) => (state.editId ? s.followUps.find((f) => f.id === state.editId) : undefined));
  const init = state.initial ?? {};
  const forOthers = hasPermission(me, "followup.forOthers");
  const [advanced, setAdvanced] = useState(Boolean(editing || init.queryId));
  const [reminders, setReminders] = useState<ReminderConfig>(
    editing?.reminders ?? { offsets: [settings.defaultReminder], customAt: [] },
  );
  const [recipients, setRecipients] = useState<string[]>(editing?.recipientIds ?? []);

  const { register, control, handleSubmit, formState } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: editing?.title ?? init.title ?? "",
      relatedUserId: editing?.relatedUserId ?? init.relatedUserId ?? "",
      relatedPersonName: editing?.relatedPersonName ?? "",
      scheduledAt: editing?.scheduledAt ?? init.scheduledAt ?? nextRoundHour(),
      priority: editing?.priority ?? init.priority ?? "medium",
      description: editing?.description ?? init.description ?? "",
      taskId: editing?.taskId ?? init.taskId ?? "",
      queryId: editing?.queryId ?? init.queryId ?? "",
      projectId: editing?.projectId ?? init.projectId ?? "",
      clientName: editing?.clientName ?? "",
      ownerId: editing?.ownerId ?? me.id,
      recurrence: editing?.recurrence?.frequency ?? "none",
      shared: (editing?.visibility ?? "private") === "shared",
    },
  });

  const onSubmit = async (v: Values) => {
    const payload = {
      title: v.title,
      scheduledAt: v.scheduledAt,
      priority: v.priority as Priority,
      relatedUserId: v.relatedUserId || undefined,
      relatedPersonName: v.relatedPersonName || undefined,
      description: v.description || undefined,
      taskId: v.taskId || undefined,
      queryId: v.queryId || undefined,
      projectId: v.projectId || undefined,
      clientName: v.clientName || undefined,
      ownerId: v.ownerId || me.id,
      recipientIds: recipients,
      reminders,
      recurrence: v.recurrence === "none" ? undefined : { frequency: v.recurrence as RecurrenceFrequency },
      visibility: (v.queryId
        ? "private"
        : v.shared || recipients.length
          ? "shared"
          : "private") as FollowUp["visibility"],
      workspaceId:
        editing?.workspaceId ??
        init.workspaceId ??
        tasks.find((t) => t.id === v.taskId)?.workspaceId ??
        queries.find((q) => q.id === v.queryId)?.workspaceId ??
        projects.find((p) => p.id === v.projectId)?.workspaceId ??
        (scope === "all"
          ? people.find((u) => u.id === v.relatedUserId)?.workspaceIds.find((w) => me.workspaceIds.includes(w))
          : scope),
    };
    if (editing) {
      if (!(await save(() => updateFollowUp(editing.id, payload)))) return;
      toast.success("Follow-up updated");
    } else {
      if (!(await save(() => createFollowUp(payload)))) return;
      toast.success("Follow-up scheduled", { description: `${v.title} · ${fmtRelativeDateTime(v.scheduledAt)}` });
    }
    close();
  };

  return (
    <DialogContent size="md" aria-describedby={undefined}>
      <form onSubmit={handleSubmit(onSubmit)} className="flex min-h-0 flex-1 flex-col" noValidate>
        <DialogHeader>
          <DialogTitle>{editing ? "Edit follow-up" : "Add follow-up"}</DialogTitle>
        </DialogHeader>
        <DialogBody inert={saving} className="flex flex-col gap-4">
          <Field label="Follow-up" htmlFor="fu-title" error={formState.errors.title?.message} required>
            <Input
              id="fu-title"
              autoFocus
              placeholder="e.g. Check website updates"
              {...register("title")}
              aria-invalid={!!formState.errors.title}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Related employee or person">
              {forOthers ? (
                <Select {...register("relatedUserId")}>
                  <option value="">— None —</option>
                  {people.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </Select>
              ) : (
                <Input placeholder="Name (optional)" {...register("relatedPersonName")} />
              )}
            </Field>
            <Field label="Priority">
              <Select {...register("priority")}>
                {(Object.keys(PRIORITY) as Priority[]).map((p) => (
                  <option key={p} value={p}>
                    {PRIORITY[p].label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field
            label="Date & exact time"
            error={formState.errors.scheduledAt?.message}
            required
            hint={`${timezone} · ${timeFormat}`}
          >
            <Controller
              control={control}
              name="scheduledAt"
              render={({ field }) => <DateTimeField idPrefix="fu-at" value={field.value} onChange={field.onChange} />}
            />
          </Field>
          <Field label="Reminders">
            <ReminderSelector value={reminders} onChange={setReminders} />
          </Field>

          <button
            type="button"
            onClick={() => setAdvanced((v) => !v)}
            className="flex items-center gap-1.5 self-start text-[13px] font-medium text-fg-2 hover:text-fg"
          >
            <ChevronDown className={cn("size-4 transition-transform", advanced && "rotate-180")} /> Advanced settings
          </button>
          {advanced && (
            <div className="flex animate-in flex-col gap-4 rounded-[14px] border border-line bg-surface-2 p-4">
              <Field label="Description">
                <Textarea rows={2} {...register("description")} placeholder="What should be checked?" />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Related task">
                  <Select {...register("taskId")}>
                    <option value="">— None —</option>
                    {tasks.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title}
                      </option>
                    ))}
                  </Select>
                </Field>
                {isSuperAdmin(me) && (
                  <Field label="Related private query" hint="Query follow-ups are always private">
                    <Select {...register("queryId")}>
                      <option value="">— None —</option>
                      {queries.map((q) => (
                        <option key={q.id} value={q.id}>
                          {q.code} · {q.title}
                        </option>
                      ))}
                    </Select>
                  </Field>
                )}
                <Field label="Related project">
                  <Select {...register("projectId")}>
                    <option value="">— None —</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Client (optional)">
                  <Input {...register("clientName")} placeholder="Client name" />
                </Field>
                {forOthers && (
                  <Field label="Follow-up owner">
                    <Select {...register("ownerId")}>
                      {people
                        .filter((u) => u.role !== "employee" || u.id === me.id)
                        .map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.name}
                          </option>
                        ))}
                    </Select>
                  </Field>
                )}
                <Field label="Repeat">
                  <Select {...register("recurrence")}>
                    <option value="none">Does not repeat</option>
                    <option value="daily">Daily</option>
                    <option value="weekdays">Every weekday</option>
                    <option value="weekly">Weekly</option>
                    <option value="monthly">Monthly</option>
                  </Select>
                </Field>
              </div>
              {forOthers && (
                <Field label="Also notify">
                  <div className="flex flex-wrap gap-1.5">
                    {people
                      .filter((u) => u.id !== me.id)
                      .map((u) => {
                        const on = recipients.includes(u.id);
                        return (
                          <button
                            type="button"
                            key={u.id}
                            aria-pressed={on}
                            onClick={() => setRecipients((r) => (on ? r.filter((x) => x !== u.id) : [...r, u.id]))}
                            className={cn(
                              "inline-flex h-8 items-center gap-1.5 rounded-full border pl-1 pr-3 text-xs font-medium",
                              on ? "border-ink bg-ink text-ink-fg" : "border-line text-fg-2 hover:bg-hover",
                            )}
                          >
                            <Avatar user={u} size={22} /> {u.name}
                          </button>
                        );
                      })}
                  </div>
                </Field>
              )}
              <div className="flex items-center justify-between gap-3 rounded-[12px] bg-surface p-3">
                <div>
                  <p className="text-[13px] font-medium">Share with the related employee</p>
                  <p className="text-xs text-fg-3">Selected notification recipients can also see this follow-up.</p>
                </div>
                <Controller
                  control={control}
                  name="shared"
                  render={({ field }) => (
                    <Switch checked={field.value} onCheckedChange={field.onChange} aria-label="Shared visibility" />
                  )}
                />
              </div>
            </div>
          )}
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={close} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={saving || formState.isSubmitting}>
            {saving ? "Saving…" : editing ? "Save" : "Schedule follow-up"}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
