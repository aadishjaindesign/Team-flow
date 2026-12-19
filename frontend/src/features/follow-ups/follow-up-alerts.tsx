"use client";

import { AlarmClock, BellRing, CalendarClock, Check, X } from "@/components/ui/icons";
import { useUsersMap } from "@/hooks/use-data";
import { useAppStore } from "@/stores/app-store";
import { useUI } from "@/stores/ui-store";
import { SNOOZE_OPTIONS } from "@shared/constants";
import { fmtTime } from "@shared/dates";
import { followUpDueAt } from "@shared/domain";
import type { FollowUp } from "@shared/types";
import { useMemo, useState } from "react";
import { toast } from "sonner";

/** Non-blocking actionable popups for follow-ups that just became due. */
export function FollowUpAlerts() {
  const alerts = useUI((s) => s.alerts);
  const followUps = useAppStore((s) => s.followUps);
  const items = useMemo(
    () =>
      alerts
        .map((a) => followUps.find((f) => f.id === a.followUpId))
        .filter((f): f is FollowUp => !!f && f.status === "pending"),
    [alerts, followUps],
  );
  if (!items.length) return null;
  return (
    <div
      className="pointer-events-none fixed bottom-20 right-3 z-[80] flex w-[min(380px,calc(100vw-24px))] flex-col gap-2 lg:bottom-5 lg:right-5"
      role="region"
      aria-label="Due follow-ups"
      aria-live="assertive"
    >
      {items.map((f) => (
        <AlertCard key={f.id} f={f} />
      ))}
    </div>
  );
}

function AlertCard({ f }: { f: FollowUp }) {
  const users = useUsersMap();
  const task = useAppStore((s) => (f.taskId ? s.tasks.find((t) => t.id === f.taskId) : undefined));
  const { dismissAlert, openFollowUp, setReschedule } = useUI.getState();
  const complete = useAppStore((s) => s.completeFollowUp);
  const snooze = useAppStore((s) => s.snoozeFollowUp);
  const [showSnooze, setShowSnooze] = useState(false);
  const related = f.relatedUserId ? users[f.relatedUserId] : undefined;
  return (
    <div className="pointer-events-auto animate-slide-up overflow-hidden rounded-[16px] border border-line bg-surface shadow-pop">
      <div className="flex items-start gap-3 p-3.5">
        <span className="relative flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-brand-soft text-brand">
          <BellRing className="size-[18px]" />
          <span className="absolute -right-0.5 -top-0.5 size-2.5 animate-ping rounded-full bg-brand" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-brand">
            Follow-up due · {fmtTime(followUpDueAt(f))}
          </p>
          <p className="mt-0.5 text-sm font-medium leading-snug">{f.title}</p>
          <p className="mt-0.5 truncate text-xs text-fg-2">
            {related?.name ?? f.relatedPersonName ?? "No person linked"}
            {task && ` · ${task.title}`}
          </p>
          {f.description && <p className="mt-1 line-clamp-2 text-xs text-fg-3">{f.description}</p>}
        </div>
        <button
          onClick={() => dismissAlert(f.id)}
          className="rounded-lg p-1 text-fg-3 hover:bg-hover"
          aria-label="Dismiss"
        >
          <X className="size-4" />
        </button>
      </div>
      {showSnooze ? (
        <div className="flex flex-wrap gap-1.5 border-t border-line bg-surface-2 px-3.5 py-2.5">
          {SNOOZE_OPTIONS.map((o) => (
            <button
              key={o.minutes}
              onClick={() => {
                snooze(f.id, o.minutes);
                dismissAlert(f.id);
                toast.success(`Snoozed ${o.label}`);
              }}
              className="h-8 rounded-[9px] border border-line bg-surface px-2.5 text-xs font-medium hover:bg-hover"
            >
              {o.label}
            </button>
          ))}
          <button
            onClick={() => (setReschedule(f.id, "snooze"), dismissAlert(f.id))}
            className="h-8 rounded-[9px] px-2 text-xs font-medium text-fg-2 hover:bg-hover"
          >
            Custom…
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-4 border-t border-line text-xs font-medium">
          <button
            onClick={() => {
              complete(f.id);
              dismissAlert(f.id);
              toast.success("Follow-up completed");
            }}
            className="flex h-10 items-center justify-center gap-1 text-success hover:bg-hover"
          >
            <Check className="size-3.5" /> Complete
          </button>
          <button
            onClick={() => setShowSnooze(true)}
            className="flex h-10 items-center justify-center gap-1 border-l border-line hover:bg-hover"
          >
            <AlarmClock className="size-3.5" /> Snooze
          </button>
          <button
            onClick={() => (setReschedule(f.id), dismissAlert(f.id))}
            className="flex h-10 items-center justify-center gap-1 border-l border-line hover:bg-hover"
          >
            <CalendarClock className="size-3.5" /> Move
          </button>
          <button
            onClick={() => (openFollowUp(f.id), dismissAlert(f.id))}
            className="flex h-10 items-center justify-center border-l border-line hover:bg-hover"
          >
            Details
          </button>
        </div>
      )}
    </div>
  );
}
