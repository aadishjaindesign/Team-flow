"use client";
import { WORKSPACE_IDS } from "@shared/config/organization";
import { PRIORITIES } from "@shared/types";

import { useVisibleProjects } from "@/hooks/use-data";
import { useUploads } from "@/hooks/use-uploads";
import { useAppStore, useCurrentUser, useSaveAction, useUserSettings } from "@/stores/app-store";
import { useUI } from "@/stores/ui-store";
import { zodResolver } from "@hookform/resolvers/zod";
import { uid } from "@shared/actions/ids";
import type { TaskInput } from "@shared/actions/types";
import { dayKey, fmtRelativeDateTime, shiftKey, zonedToISO } from "@shared/dates";
import { assignableUsers, hasPermission } from "@shared/permissions";
import type { Attachment, PastelKey, Priority, RecurrenceFrequency, ReminderConfig, WorkspaceId } from "@shared/types";
import { useEffect, useMemo, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { PAST_DUE_GRACE_MS, taskDatesProblem } from "@shared/validation";

const schema = z.object({
  title: z.string().trim().min(2, "Give the task a short title"),
  assigneeIds: z.array(z.string()).min(1, "Assign at least one person"),
  dueAt: z.string().min(1, "Choose a deadline"),
  priority: z.enum(PRIORITIES),
  description: z.string().optional(),
  workspaceId: z.enum(WORKSPACE_IDS),
  departmentId: z.string(),
  projectId: z.string().optional(),
  ownerId: z.string().optional(),
  startAt: z.string().optional(),
  estimateMinutes: z.number().int().min(0).optional(),
  color: z.string().optional(),
  approvalRequired: z.boolean(),
  reviewerId: z.string().optional(),
  recurrence: z.string(),
  recurrenceDays: z.array(z.number()),
  intervalDays: z.number().int().min(1).optional(),
  recurrenceEnd: z.string().optional(),
});
type Values = z.infer<typeof schema>;

function defaultDue(hour: string) {
  const today = dayKey(new Date());
  const iso = zonedToISO(today, hour);
  return new Date(iso) > new Date() ? iso : zonedToISO(shiftKey(today, 1), hour);
}

export function useTaskForm() {
  const { save, saving } = useSaveAction();
  const state = useUI((s) => s.taskForm);
  const close = useUI((s) => s.closeTaskForm);
  const openTask = useUI((s) => s.openTask);
  const me = useCurrentUser();
  const users = useAppStore((s) => s.users);
  const scope = useAppStore((s) => s.workspace);
  const org = useAppStore((s) => s.orgSettings);
  const settings = useUserSettings();
  const editing = useAppStore((s) => (state.editId ? s.tasks.find((t) => t.id === state.editId) : undefined));
  const createTask = useAppStore((s) => s.createTask);
  const updateTask = useAppStore((s) => s.updateTask);
  const createResolutionTask = useAppStore((s) => s.createResolutionTask);
  const createFollowUp = useAppStore((s) => s.createFollowUp);
  const projects = useVisibleProjects();
  const resolutionQuery = useAppStore((s) =>
    state.resolutionForQueryId ? s.queries.find((q) => q.id === state.resolutionForQueryId) : undefined,
  );

  const init = state.initial ?? {};
  const defaultWs: WorkspaceId =
    editing?.workspaceId ??
    init.workspaceId ??
    resolutionQuery?.workspaceId ??
    (scope !== "all"
      ? scope
      : (projects.find((p) => p.id === init.projectId)?.workspaceId ??
        users.find((u) => u.id === init.assigneeIds?.[0])?.workspaceIds[0] ??
        me.workspaceIds[0]!));

  const [showAdvanced, setShowAdvanced] = useState(Boolean(state.resolutionForQueryId) || Boolean(editing));
  const [checklist, setChecklist] = useState<string[]>(init.checklist?.map((c) => c.text) ?? []);
  const checklistIds = useRef<string[]>([]);
  const [newItem, setNewItem] = useState("");
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [reminders, setReminders] = useState<ReminderConfig>(
    editing?.reminders ?? init.reminders ?? { offsets: [settings.defaultReminder], customAt: [] },
  );
  const [followUps, setFollowUps] = useState<{ id: string; title: string; at?: string }[]>([]);
  const { upload, uploading } = useUploads();
  const fileRef = useRef<HTMLInputElement>(null);

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: editing?.title ?? init.title ?? "",
      assigneeIds: editing?.assigneeIds ?? init.assigneeIds ?? (hasPermission(me, "task.assign") ? [] : [me.id]),
      dueAt: editing?.dueAt ?? init.dueAt ?? defaultDue(org.taskDefaults.dueHour),
      priority: editing?.priority ?? init.priority ?? org.taskDefaults.priority,
      description: editing?.description ?? init.description ?? "",
      workspaceId: defaultWs,
      departmentId: editing?.departmentId ?? init.departmentId ?? "",
      projectId: editing?.projectId ?? init.projectId ?? "",
      ownerId: editing?.ownerId ?? "",
      startAt: editing?.startAt ?? "",
      estimateMinutes: editing?.estimateMinutes,
      color: editing?.color ?? "",
      approvalRequired: editing?.approvalRequired ?? init.approvalRequired ?? org.taskDefaults.approvalRequired,
      reviewerId: editing?.reviewerId ?? "",
      recurrence: editing?.recurrence?.frequency ?? "none",
      recurrenceDays: editing?.recurrence?.days ?? [],
      intervalDays: editing?.recurrence?.intervalDays ?? 2,
      recurrenceEnd: editing?.recurrence?.endDate ?? "",
    },
  });
  const { control, setValue } = form;
  const ws = useWatch({ control, name: "workspaceId" });
  const assigneeIds = useWatch({ control, name: "assigneeIds" });
  const recurrence = useWatch({ control, name: "recurrence" });
  const approvalRequired = useWatch({ control, name: "approvalRequired" });

  const candidates = useMemo(() => assignableUsers(me, users, ws), [me, users, ws]);
  const reviewers = useMemo(
    () => users.filter((u) => u.status === "active" && hasPermission(u, "task.review") && u.workspaceIds.includes(ws)),
    [users, ws],
  );
  useEffect(() => {
    // Keep assignees valid when the workspace changes.
    const valid = assigneeIds.filter((id) => candidates.some((c) => c.id === id));
    if (valid.length !== assigneeIds.length) setValue("assigneeIds", valid);
  }, [ws, candidates, assigneeIds, setValue]);

  const onSubmit = async (v: Values) => {
    if (uploading || saving) return;
    const dates = taskDatesProblem(v.startAt || undefined, v.dueAt);
    if (dates) return form.setError("dueAt", { message: dates }, { shouldFocus: true });
    // New open tasks need a future deadline; existing overdue tasks can still be edited.
    if (!editing && init.status !== "completed" && new Date(v.dueAt).getTime() < Date.now() - PAST_DUE_GRACE_MS)
      return form.setError("dueAt", { message: "Choose a deadline in the future." }, { shouldFocus: true });
    const rec =
      v.recurrence === "none"
        ? undefined
        : {
            frequency: v.recurrence as RecurrenceFrequency,
            days:
              v.recurrence === "selected_days"
                ? v.recurrenceDays
                : v.recurrence === "weekly"
                  ? [new Date(v.dueAt).getDay()]
                  : undefined,
            intervalDays: v.recurrence === "interval" ? v.intervalDays : undefined,
            endDate: v.recurrenceEnd || undefined,
          };
    const payload: TaskInput = {
      title: v.title,
      assigneeIds: v.assigneeIds,
      dueAt: v.dueAt,
      priority: v.priority as Priority,
      description: v.description?.trim() || undefined,
      workspaceId: v.workspaceId,
      departmentId: v.departmentId || users.find((u) => u.id === v.assigneeIds[0])?.departmentId,
      projectId: v.projectId || undefined,
      ownerId: v.ownerId || v.assigneeIds[0],
      startAt: v.startAt || undefined,
      estimateMinutes: v.estimateMinutes || undefined,
      color: (v.color || undefined) as PastelKey | undefined,
      approvalRequired: v.approvalRequired,
      reviewerId: v.approvalRequired ? v.reviewerId || undefined : undefined,
      reminders,
      recurrence: rec,
      status: init.status,
    };

    if (editing) {
      delete payload.status;
      if (!(await save(() => updateTask(editing.id, payload)))) return;
      toast.success("Task updated");
      close();
      return;
    }

    payload.checklist = checklist.map((text, i) => ({
      id: (checklistIds.current[i] ??= uid("chk")),
      text,
      done: false,
    }));
    payload.attachments = attachments;
    const created = await save(() =>
      state.resolutionForQueryId ? createResolutionTask(state.resolutionForQueryId, payload) : createTask(payload),
    );
    if (!created) return;
    const id = created.result;
    for (const f of followUps) {
      if (f.title.trim() && f.at)
        createFollowUp({
          title: f.title,
          scheduledAt: f.at,
          priority: v.priority as Priority,
          taskId: id,
          relatedUserId: v.assigneeIds[0],
          workspaceId: v.workspaceId,
          queryId: undefined,
        });
    }
    const names = v.assigneeIds.map((a) => users.find((u) => u.id === a)?.name).join(", ");
    toast.success(state.resolutionForQueryId ? "Confidential resolution task created" : "Task created", {
      description: `${names} · due ${fmtRelativeDateTime(v.dueAt)}`,
      action: { label: "Open", onClick: () => openTask(id) },
    });
    close();
  };

  const title = editing
    ? "Edit task"
    : state.resolutionForQueryId
      ? "Create confidential resolution task"
      : (state.title ?? "Create task");

  return {
    form,
    title,
    editing,
    close,
    onSubmit,
    saving,
    uploading,
    candidates,
    resolutionId: state.resolutionForQueryId,
    resolutionQuery,
    showAdvanced,
    setShowAdvanced,
    advanced: {
      form,
      me,
      users,
      editing,
      projects,
      ws,
      assigneeIds,
      reviewers,
      recurrence,
      approvalRequired,
      checklist: { items: checklist, setChecklist, newItem, setNewItem },
      files: { attachments, setAttachments, upload, fileRef },
      reminders,
      setReminders,
      followUps,
      setFollowUps,
    },
  };
}
