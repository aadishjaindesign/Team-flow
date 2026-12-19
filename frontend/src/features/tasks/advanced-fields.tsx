"use client";
import { MAX_FILE_MB } from "@shared/config/limits";

import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/controls";
import { DateTimeField, ReminderSelector } from "@/components/ui/date-time";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Paperclip, Plus, Timer, Trash2, X } from "@/components/ui/icons";
import { cn } from "@/lib/utils";
import { uid } from "@shared/actions/ids";
import { DEPARTMENTS, WORKSPACES } from "@shared/config/organization";
import { PASTELS, PASTEL_CLASS } from "@shared/constants";
import { hasPermission, isSuperAdmin } from "@shared/permissions";
import { Controller } from "react-hook-form";

import type { useTaskForm } from "./use-task-form";
const ESTIMATES = [15, 30, 45, 60, 90, 120, 180, 240, 360, 480];
const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];

type FieldProps = { model: ReturnType<typeof useTaskForm>["advanced"] };
export function AdvancedFields({ model }: FieldProps) {
  const {
    me,
    users,
    editing,
    projects,
    reminders,
    setReminders,
    followUps,
    setFollowUps,
    form,
    ws,
    assigneeIds,
    approvalRequired,
    reviewers,
  } = model;
  const { register, control } = form;
  return (
    <div className="flex animate-in flex-col gap-4 rounded-[14px] border border-line bg-surface-2 p-4">
      <Field label="Description">
        <Textarea placeholder="Instructions, links, expectations…" rows={3} {...register("description")} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-3">
        {(isSuperAdmin(me) || me.workspaceIds.length > 1) && (
          <Field label="Workspace">
            <Select {...register("workspaceId")}>
              {WORKSPACES.filter((w) => me.workspaceIds.includes(w.id)).map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Field label="Department">
          <Select {...register("departmentId")}>
            <option value="">From primary assignee</option>
            {DEPARTMENTS.filter((d) => d.workspaceIds.includes(ws)).map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Project">
          <Select {...register("projectId")}>
            <option value="">No project</option>
            {projects
              .filter((p) => p.workspaceId === ws)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
          </Select>
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Primary task owner" hint="Defaults to the first assignee">
          <Select {...register("ownerId")}>
            <option value="">First assignee</option>
            {assigneeIds.map((id) => (
              <option key={id} value={id}>
                {users.find((u) => u.id === id)?.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Estimated duration">
          <Controller
            control={control}
            name="estimateMinutes"
            render={({ field }) => (
              <Select
                value={field.value ?? ""}
                onChange={(e) => field.onChange(e.target.value ? Number(e.target.value) : undefined)}
              >
                <option value="">Not set</option>
                {ESTIMATES.map((m) => (
                  <option key={m} value={m}>
                    {m < 60 ? `${m} min` : `${m / 60} h`}
                  </option>
                ))}
              </Select>
            )}
          />
        </Field>
      </div>
      <Field label="Start date & time">
        <Controller
          control={control}
          name="startAt"
          render={({ field }) => <DateTimeField value={field.value || undefined} onChange={field.onChange} />}
        />
      </Field>

      {!editing && <ChecklistField {...model.checklist} />}

      {!editing && <AttachmentField {...model.files} />}

      <Field label="Card colour" hint="Defaults to the department colour">
        <Controller
          control={control}
          name="color"
          render={({ field }) => (
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Card colour">
              <button
                type="button"
                role="radio"
                aria-checked={!field.value}
                onClick={() => field.onChange("")}
                className={cn(
                  "h-8 rounded-full border px-3 text-xs font-medium",
                  !field.value ? "border-ink" : "border-line text-fg-2",
                )}
              >
                Auto
              </button>
              {PASTELS.map((p) => (
                <button
                  type="button"
                  role="radio"
                  aria-checked={field.value === p.key}
                  key={p.key}
                  title={p.label}
                  aria-label={p.label}
                  onClick={() => field.onChange(p.key)}
                  className={cn(
                    PASTEL_CLASS[p.key],
                    "size-8 rounded-full border-2 bg-[var(--pastel-bg)] transition-transform",
                    field.value === p.key ? "scale-110 border-ink" : "border-transparent",
                  )}
                />
              ))}
            </div>
          )}
        />
      </Field>

      <Field label="Reminders">
        <ReminderSelector value={reminders} onChange={setReminders} />
      </Field>

      {!editing && hasPermission(me, "followup.create") && (
        <Field label="Follow-ups" hint="Each follow-up gets its own time, status and history.">
          <div className="flex flex-col gap-2">
            {followUps.map((f, i) => (
              <div key={f.id} className="grid gap-2 sm:grid-cols-[1fr_1.3fr_auto]">
                <Input
                  value={f.title}
                  placeholder="e.g. Review homepage"
                  onChange={(e) =>
                    setFollowUps((l) => l.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))
                  }
                />
                <DateTimeField
                  value={f.at}
                  onChange={(at) => setFollowUps((l) => l.map((x, j) => (j === i ? { ...x, at } : x)))}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Remove follow-up"
                  onClick={() => setFollowUps((l) => l.filter((_, j) => j !== i))}
                >
                  <Trash2 />
                </Button>
              </div>
            ))}
            <Button
              type="button"
              size="sm"
              variant="secondary"
              className="self-start"
              onClick={() => setFollowUps((l) => [...l, { id: uid("tmp"), title: "" }])}
            >
              <Timer /> Add follow-up
            </Button>
          </div>
        </Field>
      )}

      <RepeatFields model={model} />
      <div className="flex items-center justify-between gap-3 rounded-[12px] bg-surface p-3">
        <div>
          <p className="text-[13px] font-medium">Approval required</p>
          <p className="text-xs text-fg-3">Work must be submitted and approved before completion.</p>
        </div>
        <Controller
          control={control}
          name="approvalRequired"
          render={({ field }) => (
            <Switch checked={field.value} onCheckedChange={field.onChange} aria-label="Approval required" />
          )}
        />
      </div>
      {approvalRequired && (
        <Field label="Reviewer" hint="Defaults to department managers and the Super Admin">
          <Select {...register("reviewerId")}>
            <option value="">Department managers & Super Admin</option>
            {reviewers.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </Select>
        </Field>
      )}
    </div>
  );
}

function RepeatFields({ model }: FieldProps) {
  const {
    form: { register, control },
    recurrence,
  } = model;
  return (
    <>
      {" "}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Repeat">
          <Select {...register("recurrence")}>
            <option value="none">Does not repeat</option>
            <option value="daily">Daily</option>
            <option value="weekdays">Every weekday</option>
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
            <option value="selected_days">Selected days</option>
            <option value="interval">Custom interval</option>
          </Select>
        </Field>
        {recurrence !== "none" && (
          <Field label="End date (optional)">
            <Input type="date" {...register("recurrenceEnd")} />
          </Field>
        )}
      </div>
      {recurrence === "selected_days" && (
        <Controller
          control={control}
          name="recurrenceDays"
          render={({ field }) => (
            <div className="flex gap-1.5" aria-label="Repeat on days">
              {WEEKDAYS.map((d, i) => {
                const on = field.value.includes(i);
                return (
                  <button
                    type="button"
                    key={i}
                    aria-pressed={on}
                    onClick={() => field.onChange(on ? field.value.filter((x) => x !== i) : [...field.value, i])}
                    className={cn(
                      "size-9 rounded-full border text-xs font-medium",
                      on ? "border-ink bg-ink text-ink-fg" : "border-line text-fg-2",
                    )}
                  >
                    {d}
                  </button>
                );
              })}
            </div>
          )}
        />
      )}
      {recurrence === "interval" && (
        <Field label="Repeat every (days)">
          <Input type="number" min={1} {...register("intervalDays", { valueAsNumber: true })} className="w-28" />
        </Field>
      )}
    </>
  );
}

type AdvancedModel = FieldProps["model"];
function ChecklistField({ items: checklist, setChecklist, newItem, setNewItem }: AdvancedModel["checklist"]) {
  return (
    <Field label="Checklist">
      <div className="flex flex-col gap-1.5">
        {checklist.map((c, i) => (
          <div key={i} className="flex items-center gap-2 rounded-lg bg-surface px-3 py-2 text-[13px]">
            <span className="size-3.5 rounded border border-line-strong" />
            <span className="flex-1">{c}</span>
            <button
              type="button"
              onClick={() => setChecklist((l) => l.filter((_, j) => j !== i))}
              aria-label="Remove item"
              className="text-fg-3 hover:text-error"
            >
              <X className="size-3.5" />
            </button>
          </div>
        ))}
        <div className="flex gap-2">
          <Input
            value={newItem}
            onChange={(e) => setNewItem(e.target.value)}
            placeholder="Add checklist item and press Enter"
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                if (newItem.trim()) setChecklist((l) => [...l, newItem.trim()]);
                setNewItem("");
              }
            }}
          />
          <Button
            type="button"
            variant="secondary"
            size="icon"
            aria-label="Add checklist item"
            onClick={() => {
              if (newItem.trim()) setChecklist((l) => [...l, newItem.trim()]);
              setNewItem("");
            }}
          >
            <Plus />
          </Button>
        </div>
      </div>
    </Field>
  );
}

function AttachmentField({ attachments, setAttachments, upload, fileRef }: AdvancedModel["files"]) {
  return (
    <Field label="Attachments" hint={`Up to ${MAX_FILE_MB} MB per file.`}>
      <div className="flex flex-wrap items-center gap-2">
        {attachments.map((a) => (
          <span key={a.id} className="inline-flex h-8 items-center gap-1.5 rounded-full bg-surface px-3 text-xs">
            <Paperclip className="size-3.5" /> {a.name}
            <button
              type="button"
              onClick={() => setAttachments((l) => l.filter((x) => x.id !== a.id))}
              aria-label={`Remove ${a.name}`}
            >
              <X className="size-3" />
            </button>
          </span>
        ))}
        <input
          ref={fileRef}
          type="file"
          multiple
          hidden
          onChange={async (e) => {
            const atts = await upload(e.target.files);
            setAttachments((l) => [...l, ...atts]);
            e.target.value = "";
          }}
        />
        <Button type="button" size="sm" variant="secondary" onClick={() => fileRef.current?.click()}>
          <Paperclip /> Add files
        </Button>
      </div>
    </Field>
  );
}
