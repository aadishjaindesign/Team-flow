"use client";

import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/display";
import { Input } from "@/components/ui/form";
import {
  CalendarClock,
  Check,
  CircleSlash,
  ExternalLink,
  History,
  ListTodo,
  MessageSquarePlus,
  Timer,
} from "@/components/ui/icons";
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/overlay";
import { useUsersMap } from "@/hooks/use-data";
import { cn } from "@/lib/utils";
import { useAppStore, useCurrentUser, useSaveAction } from "@/stores/app-store";
import { useUI } from "@/stores/ui-store";
import { PRIORITY } from "@shared/constants";
import { fmtRelativeDateTime, fmtTime } from "@shared/dates";
import { describeRecurrence, followUpDueAt } from "@shared/domain";
import { canManageFollowUp, isSuperAdmin } from "@shared/permissions";
import type { FollowUp } from "@shared/types";
import { usePanelRouter } from "@/lib/panel-navigation";
import { useState } from "react";
import { toast } from "sonner";
import { SnoozeMenu } from "./follow-up-card";

const EVENT_LABEL: Record<FollowUp["history"][number]["type"], string> = {
  created: "Created",
  snoozed: "Snoozed",
  rescheduled: "Rescheduled",
  completed: "Completed",
  cancelled: "Cancelled",
  update: "Update",
  reopened: "Reopened",
  reminded: "Reminder sent",
};

export function FollowUpDetailDialog() {
  const id = useUI((s) => s.openFollowUpId);
  const openFollowUp = useUI((s) => s.openFollowUp);
  const f = useAppStore((s) => s.followUps.find((x) => x.id === id));
  return (
    <Dialog open={!!id} onOpenChange={(o) => !o && openFollowUp(undefined)}>
      <DialogContent size="md" aria-describedby={undefined}>
        {f ? <Detail key={f.id} f={f} /> : <DialogTitle className="p-6">Follow-up not found</DialogTitle>}
      </DialogContent>
    </Dialog>
  );
}

function Detail({ f }: { f: FollowUp }) {
  const me = useCurrentUser();
  const users = useUsersMap();
  const router = usePanelRouter();
  const ui = useUI.getState;
  const store = useAppStore.getState;
  const task = useAppStore((s) => (f.taskId ? s.tasks.find((t) => t.id === f.taskId) : undefined));
  const query = useAppStore((s) => (f.queryId ? s.queries.find((q) => q.id === f.queryId) : undefined));
  const { save, saving } = useSaveAction();
  const [update, setUpdate] = useState("");
  const canManage = canManageFollowUp(me, f);
  const due = followUpDueAt(f);
  const overdue = f.status === "pending" && new Date(due) < new Date();

  return (
    <>
      <DialogHeader>
        <DialogTitle>{f.title}</DialogTitle>
        <p className={cn("text-[13px]", overdue ? "font-medium text-brand" : "text-fg-2")}>
          {fmtRelativeDateTime(due)}
          {f.snoozedUntil && ` (snoozed from ${fmtTime(f.scheduledAt)})`}
          {overdue && " · missed — still open"}
        </p>
      </DialogHeader>
      <DialogBody className="flex flex-col gap-4">
        {f.description && <p className="whitespace-pre-wrap text-sm text-fg-2">{f.description}</p>}
        <div className="grid grid-cols-2 gap-3 text-[13px]">
          <div>
            <p className="text-xs text-fg-3">Owner</p>
            <p className="flex items-center gap-1.5">
              <Avatar user={users[f.ownerId]} size={20} /> {users[f.ownerId]?.name}
            </p>
          </div>
          {f.relatedUserId && (
            <div>
              <p className="text-xs text-fg-3">Related employee</p>
              <p className="flex items-center gap-1.5">
                <Avatar user={users[f.relatedUserId]} size={20} /> {users[f.relatedUserId]?.name}
              </p>
            </div>
          )}
          <div>
            <p className="text-xs text-fg-3">Priority</p>
            <p>{PRIORITY[f.priority].label}</p>
          </div>
          <div>
            <p className="text-xs text-fg-3">Visibility</p>
            <p>{f.visibility === "private" ? "Private" : "Shared"}</p>
          </div>
          {f.recurrence && (
            <div>
              <p className="text-xs text-fg-3">Repeats</p>
              <p>{describeRecurrence(f.recurrence)}</p>
            </div>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {task && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => (ui().openFollowUp(undefined), ui().openTask(task.id))}
            >
              <ListTodo /> Open task
            </Button>
          )}
          {query && isSuperAdmin(me) && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => (ui().openFollowUp(undefined), router.push(`/help-desk?q=${query.id}`))}
            >
              <ExternalLink /> Open query {query.code}
            </Button>
          )}
        </div>

        {(canManage || f.visibility === "shared") && (
          <form
            className="flex gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!update.trim()) return;
              if (!(await save(() => store().addFollowUpUpdate(f.id, update)))) return;
              setUpdate("");
            }}
          >
            <Input
              disabled={saving}
              value={update}
              onChange={(e) => setUpdate(e.target.value)}
              placeholder="Add an update…"
              className="h-9"
            />
            <Button type="submit" disabled={saving || !update.trim()} size="sm" variant="secondary" className="h-9">
              <MessageSquarePlus /> Add
            </Button>
          </form>
        )}

        <div>
          <p className="mb-2 flex items-center gap-1.5 text-[13px] font-medium text-fg-2">
            <History className="size-4" /> History
          </p>
          <ol className="relative flex flex-col gap-2.5 border-l border-line pl-4">
            {f.history.map((h) => (
              <li key={h.id} className="relative text-[13px]">
                <span className="absolute -left-[21px] top-1.5 size-2.5 rounded-full border-2 border-surface bg-line-strong" />
                <span className="font-medium">{EVENT_LABEL[h.type]}</span>
                {h.detail && <span className="text-fg-2"> · {h.detail}</span>}
                <span className="block text-[11px] text-fg-3">
                  {users[h.by]?.name} · {fmtRelativeDateTime(h.at)}
                </span>
              </li>
            ))}
          </ol>
        </div>
      </DialogBody>
      {canManage && (
        <DialogFooter className="flex-wrap sm:justify-between">
          <div className="flex gap-2">
            {f.status === "pending" && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() =>
                  ui().askConfirm({
                    title: "Cancel this follow-up?",
                    description: "It will stay in history as cancelled.",
                    confirmLabel: "Cancel follow-up",
                    tone: "danger",
                    onConfirm: () => {
                      store().cancelFollowUp(f.id);
                      toast.success("Follow-up cancelled");
                    },
                  })
                }
              >
                <CircleSlash /> Cancel
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                ui().openFollowUp(undefined);
                ui().openFollowUpForm({
                  initial: {
                    title: f.title,
                    taskId: f.taskId,
                    relatedUserId: f.relatedUserId,
                    projectId: f.projectId,
                    queryId: f.queryId,
                    priority: f.priority,
                    workspaceId: f.workspaceId,
                  },
                });
              }}
            >
              <Timer /> Create next
            </Button>
          </div>
          {f.status === "pending" && (
            <div className="flex gap-2">
              <SnoozeMenu f={f} size="md" />
              <Button size="sm" variant="secondary" className="h-9" onClick={() => ui().setReschedule(f.id)}>
                <CalendarClock /> Reschedule
              </Button>
              <Button
                size="sm"
                variant="dark"
                className="h-9"
                onClick={() => {
                  store().completeFollowUp(f.id);
                  toast.success("Follow-up completed");
                }}
              >
                <Check /> Mark done
              </Button>
            </div>
          )}
        </DialogFooter>
      )}
    </>
  );
}
