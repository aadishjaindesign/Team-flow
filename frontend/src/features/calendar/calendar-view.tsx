"use client";

import { addMonths, eachDayOfInterval, endOfMonth, endOfWeek, format, startOfMonth, startOfWeek } from "date-fns";
import {
  AlarmClock,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  ListTodo,
  MessageSquareLock,
  Repeat,
  Timer,
  type AppIcon,
} from "@/components/ui/icons";
import { usePanelRouter } from "@/lib/panel-navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/controls";
import { DateTimeField } from "@/components/ui/date-time";
import { Card, EmptyState } from "@/components/ui/display";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/overlay";
import { useMyReminders, useVisibleFollowUps, useVisibleQueries, useVisibleTasks } from "@/hooks/use-data";
import {
  dayKey,
  fmtDate,
  fmtRelativeDateTime,
  fmtTime,
  fmtWeekday,
  keyToNaive,
  naiveToKey,
  shiftKey,
  timeKey,
  zonedToISO,
} from "@shared/dates";
import { followUpDueAt, isQueryOpen, isTaskOverdue, isTerminal, upcomingOccurrences } from "@shared/domain";
import { cn } from "@/lib/utils";
import { canEditTask, canManageFollowUp, isSuperAdmin } from "@shared/permissions";
import { useAppStore, useCurrentUser } from "@/stores/app-store";
import { useUI } from "@/stores/ui-store";
import type { Task } from "@shared/types";

export type CalendarEventKind = "task" | "followup" | "reminder" | "approval" | "query" | "recurring";

export interface CalendarEvent {
  id: string;
  kind: CalendarEventKind;
  title: string;
  at: string;
  refId: string;
  done?: boolean;
  overdue?: boolean;
  canReschedule: boolean;
}

const KIND: Record<CalendarEventKind, { label: string; icon: AppIcon; cls: string }> = {
  task: { label: "Task deadline", icon: ListTodo, cls: "pastel-blue" },
  followup: { label: "Follow-up", icon: Timer, cls: "pastel-red" },
  reminder: { label: "Reminder", icon: AlarmClock, cls: "pastel-yellow" },
  approval: { label: "Revision deadline", icon: ClipboardCheck, cls: "pastel-lavender" },
  query: { label: "Query resolution deadline", icon: MessageSquareLock, cls: "pastel-pink" },
  recurring: { label: "Recurring (upcoming)", icon: Repeat, cls: "pastel-grey" },
};

export function useCalendarEvents(only?: "tasks", tasksOverride?: Task[]): CalendarEvent[] {
  const me = useCurrentUser();
  const visibleTasks = useVisibleTasks();
  const tasks = tasksOverride ?? visibleTasks;
  const followUps = useVisibleFollowUps();
  const reminders = useMyReminders();
  const queries = useVisibleQueries();
  return useMemo(() => {
    const now = new Date();
    const ev: CalendarEvent[] = [];
    for (const t of tasks) {
      const revision = t.status === "revision" ? t.approvals.at(-1)?.revisionDueAt : undefined;
      ev.push({
        id: `task-${t.id}`,
        kind: revision ? "approval" : "task",
        title: t.title,
        at: t.dueAt,
        refId: t.id,
        done: isTerminal(t.status),
        overdue: isTaskOverdue(t, now),
        canReschedule: canEditTask(me, t) && !isTerminal(t.status),
      });
      if (t.recurrence && !isTerminal(t.status)) {
        for (const occ of upcomingOccurrences(t.recurrence, t.dueAt, 3)) {
          ev.push({
            id: `rec-${t.id}-${occ}`,
            kind: "recurring",
            title: t.title,
            at: occ,
            refId: t.id,
            canReschedule: false,
          });
        }
      }
    }
    if (only !== "tasks") {
      for (const f of followUps) {
        if (f.status === "cancelled") continue;
        ev.push({
          id: `fu-${f.id}`,
          kind: "followup",
          title: f.title,
          at: followUpDueAt(f),
          refId: f.id,
          done: f.status === "done",
          overdue: f.status === "pending" && new Date(followUpDueAt(f)) < now,
          canReschedule: canManageFollowUp(me, f) && f.status === "pending",
        });
      }
      for (const r of reminders)
        ev.push({
          id: `rem-${r.id}`,
          kind: "reminder",
          title: r.title,
          at: r.at,
          refId: r.id,
          done: r.done,
          canReschedule: !r.done,
        });
      if (isSuperAdmin(me)) {
        for (const q of queries) {
          if (q.resolutionDeadline && isQueryOpen(q))
            ev.push({
              id: `q-${q.id}`,
              kind: "query",
              title: `${q.code} · ${q.title}`,
              at: q.resolutionDeadline,
              refId: q.id,
              canReschedule: true,
            });
        }
      }
    }
    return ev.sort((a, b) => a.at.localeCompare(b.at));
  }, [tasks, followUps, reminders, queries, me, only]);
}

function EventChip({ e, compact }: { e: CalendarEvent; compact?: boolean }) {
  const router = usePanelRouter();
  const ui = useUI.getState;
  const store = useAppStore.getState;
  const [draft, setDraft] = useState<string | undefined>(e.at);
  const meta = KIND[e.kind];
  const Icon = meta.icon;

  const open = () => {
    if (e.kind === "task" || e.kind === "approval" || e.kind === "recurring") ui().openTask(e.refId);
    else if (e.kind === "followup") ui().openFollowUp(e.refId);
    else if (e.kind === "query") router.push(`/help-desk?q=${e.refId}`);
    else router.push("/notes?tab=reminders");
  };
  const save = () => {
    if (!draft || draft === e.at) return;
    if (e.kind === "task" || e.kind === "approval") store().updateTask(e.refId, { dueAt: draft });
    else if (e.kind === "followup") store().rescheduleFollowUp(e.refId, draft);
    else if (e.kind === "reminder") store().updateReminder(e.refId, { at: draft });
    else if (e.kind === "query") store().setResolutionDeadline(e.refId, draft);
    toast.success("Rescheduled — reminders updated", { description: fmtRelativeDateTime(draft) });
  };

  return (
    <Popover onOpenChange={(o) => o && setDraft(e.at)}>
      <PopoverTrigger asChild>
        <button
          className={cn(
            meta.cls,
            "flex w-full items-center gap-1.5 rounded-lg bg-[var(--pastel-bg)] text-left text-[var(--pastel-fg)] transition-[filter] hover:brightness-[0.97]",
            compact ? "px-1.5 py-0.5 text-[11px]" : "px-2.5 py-1.5 text-xs",
            e.done && "opacity-55 line-through",
            e.kind === "recurring" && "border border-dashed border-[var(--pastel-fg)]/30 bg-transparent",
            e.overdue && "ring-1 ring-brand",
          )}
        >
          <Icon className={cn("shrink-0", compact ? "size-3" : "size-3.5")} aria-hidden />
          <span className="shrink-0 tabular-nums opacity-80">{fmtTime(e.at)}</span>
          <span className="truncate font-medium">{e.title}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[300px]">
        <div className="flex items-start gap-2.5">
          <span
            className={cn(
              meta.cls,
              "flex size-8 shrink-0 items-center justify-center rounded-[9px] bg-[var(--pastel-bg)] text-[var(--pastel-fg)]",
            )}
          >
            <Icon className="size-4" />
          </span>
          <div className="min-w-0">
            <p className="text-xs text-fg-3">{meta.label}</p>
            <p className="text-sm font-medium leading-snug">{e.title}</p>
            <p className={cn("mt-0.5 text-xs", e.overdue ? "font-medium text-brand" : "text-fg-2")}>
              {fmtRelativeDateTime(e.at)}
              {e.overdue && " · overdue"}
            </p>
          </div>
        </div>
        {e.canReschedule && (
          <div className="mt-3 flex flex-col gap-2 border-t border-line pt-3">
            <p className="text-xs font-medium text-fg-2">Reschedule</p>
            <DateTimeField value={draft} onChange={setDraft} />
          </div>
        )}
        <div className="mt-3 flex justify-end gap-2">
          {e.canReschedule && (
            <Button size="sm" variant="secondary" onClick={save} disabled={!draft || draft === e.at}>
              Save time
            </Button>
          )}
          <Button size="sm" variant="dark" onClick={open}>
            Open
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

type View = "day" | "week" | "month" | "agenda";

export function CalendarView({ only, tasksOverride }: { only?: "tasks"; tasksOverride?: Task[] }) {
  const events = useCalendarEvents(only, tasksOverride);
  const today = dayKey(new Date());
  const [view, setView] = useState<View>("month");
  const [anchor, setAnchor] = useState(today);
  const byDay = useMemo(() => {
    const m: Record<string, CalendarEvent[]> = {};
    for (const e of events) (m[dayKey(e.at)] ||= []).push(e);
    return m;
  }, [events]);

  const step = (dir: 1 | -1) => {
    if (view === "month") setAnchor(naiveToKey(addMonths(keyToNaive(anchor), dir)));
    else setAnchor(shiftKey(anchor, view === "week" ? 7 * dir : view === "agenda" ? 14 * dir : dir));
  };
  const anchorDate = keyToNaive(anchor);
  const title =
    view === "month"
      ? format(anchorDate, "MMMM yyyy")
      : view === "week"
        ? `${format(startOfWeek(anchorDate, { weekStartsOn: 1 }), "d MMM")} – ${format(endOfWeek(anchorDate, { weekStartsOn: 1 }), "d MMM yyyy")}`
        : view === "day"
          ? format(anchorDate, "EEEE, d MMMM")
          : `From ${format(anchorDate, "d MMM")}`;

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-col gap-3 border-b border-line px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => setAnchor(today)}>
            Today
          </Button>
          <div className="flex">
            <button
              onClick={() => step(-1)}
              className="rounded-lg p-1.5 text-fg-2 hover:bg-hover"
              aria-label="Previous"
            >
              <ChevronLeft className="size-5" />
            </button>
            <button onClick={() => step(1)} className="rounded-lg p-1.5 text-fg-2 hover:bg-hover" aria-label="Next">
              <ChevronRight className="size-5" />
            </button>
          </div>
          <h2 className="text-[15px] font-medium">{title}</h2>
        </div>
        <Segmented
          size="sm"
          value={view}
          onChange={setView}
          ariaLabel="Calendar view"
          options={[
            { value: "day", label: "Day" },
            { value: "week", label: "Week" },
            { value: "month", label: "Month" },
            { value: "agenda", label: "Agenda" },
          ]}
        />
      </div>

      {view === "month" && (
        <MonthGrid anchor={anchor} byDay={byDay} today={today} onPickDay={(k) => (setAnchor(k), setView("day"))} />
      )}
      {view === "week" && <WeekColumns anchor={anchor} byDay={byDay} today={today} />}
      {view === "day" && <DayTimeline dayKeyStr={anchor} events={byDay[anchor] ?? []} />}
      {view === "agenda" && <Agenda anchor={anchor} byDay={byDay} today={today} />}

      <div className="flex flex-wrap gap-x-4 gap-y-1.5 border-t border-line px-4 py-2.5">
        {(Object.keys(KIND) as CalendarEventKind[])
          .filter((k) => !only || ["task", "approval", "recurring"].includes(k))
          .map((k) => {
            const I = KIND[k].icon;
            return (
              <span key={k} className={cn(KIND[k].cls, "inline-flex items-center gap-1.5 text-xs text-fg-2")}>
                <span className="flex size-4 items-center justify-center rounded bg-[var(--pastel-bg)] text-[var(--pastel-fg)]">
                  <I className="size-2.5" />
                </span>
                {KIND[k].label}
              </span>
            );
          })}
      </div>
    </Card>
  );
}

function MonthGrid({
  anchor,
  byDay,
  today,
  onPickDay,
}: {
  anchor: string;
  byDay: Record<string, CalendarEvent[]>;
  today: string;
  onPickDay: (k: string) => void;
}) {
  const d = keyToNaive(anchor);
  const days = eachDayOfInterval({
    start: startOfWeek(startOfMonth(d), { weekStartsOn: 1 }),
    end: endOfWeek(endOfMonth(d), { weekStartsOn: 1 }),
  });
  const month = d.getMonth();
  return (
    <div className="scrollbar-thin overflow-x-auto">
      <div className="grid min-w-[720px] grid-cols-7">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((w) => (
          <div key={w} className="border-b border-line px-2.5 py-2 text-xs font-medium text-fg-3">
            {w}
          </div>
        ))}
        {days.map((day) => {
          const k = naiveToKey(day);
          const list = byDay[k] ?? [];
          return (
            <div
              key={k}
              className={cn(
                "min-h-[112px] border-b border-r border-line p-1.5 [&:nth-child(7n)]:border-r-0",
                day.getMonth() !== month && "bg-surface-2/70",
              )}
            >
              <button
                onClick={() => onPickDay(k)}
                className={cn(
                  "mb-1 flex size-7 items-center justify-center rounded-full text-xs tabular-nums hover:bg-hover",
                  k === today
                    ? "bg-brand font-semibold text-white hover:bg-brand"
                    : day.getMonth() !== month
                      ? "text-fg-3"
                      : "text-fg",
                )}
                aria-label={`Open ${format(day, "d MMMM")}`}
              >
                {format(day, "d")}
              </button>
              <div className="flex flex-col gap-0.5">
                {list.slice(0, 3).map((e) => (
                  <EventChip key={e.id} e={e} compact />
                ))}
                {list.length > 3 && (
                  <button
                    onClick={() => onPickDay(k)}
                    className="px-1.5 text-left text-[11px] font-medium text-fg-2 hover:text-fg"
                  >
                    +{list.length - 3} more
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function WeekColumns({
  anchor,
  byDay,
  today,
}: {
  anchor: string;
  byDay: Record<string, CalendarEvent[]>;
  today: string;
}) {
  const start = naiveToKey(startOfWeek(keyToNaive(anchor), { weekStartsOn: 1 }));
  const days = Array.from({ length: 7 }, (_, i) => shiftKey(start, i));
  return (
    <div className="scrollbar-thin overflow-x-auto">
      <div className="grid min-w-[840px] grid-cols-7 divide-x divide-line">
        {days.map((k) => {
          const iso = zonedToISO(k, "12:00");
          return (
            <div key={k} className="min-h-[420px] p-2">
              <div className={cn("mb-2 flex items-baseline gap-1.5 px-1", k === today && "text-brand")}>
                <span className="text-xs font-medium uppercase">{fmtWeekday(iso)}</span>
                <span className="text-lg font-medium tabular-nums">{fmtDate(iso, "short").split(" ")[0]}</span>
              </div>
              <div className="flex flex-col gap-1">
                {(byDay[k] ?? []).map((e) => (
                  <EventChip key={e.id} e={e} />
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function DayTimeline({ dayKeyStr, events }: { dayKeyStr: string; events: CalendarEvent[] }) {
  const hours = Array.from({ length: 17 }, (_, i) => i + 6);
  const byHour: Record<number, CalendarEvent[]> = {};
  for (const e of events) {
    const h = Math.max(6, Math.min(22, Number(timeKey(e.at).slice(0, 2))));
    (byHour[h] ||= []).push(e);
  }
  const nowKey = dayKey(new Date());
  const nowHour = Number(timeKey(new Date()).slice(0, 2));
  if (!events.length)
    return (
      <EmptyState
        icon={Timer}
        title="Nothing scheduled"
        description={`No deadlines, follow-ups or reminders on ${fmtDate(zonedToISO(dayKeyStr, "12:00"), "long")}.`}
      />
    );
  return (
    <div className="divide-y divide-line">
      {hours.map((h) => (
        <div
          key={h}
          className={cn(
            "flex min-h-[52px] gap-3 px-4 py-1.5",
            nowKey === dayKeyStr && nowHour === h && "bg-brand-soft/30",
          )}
        >
          <span className="w-16 shrink-0 pt-1.5 text-xs tabular-nums text-fg-3">
            {fmtTime(zonedToISO(dayKeyStr, `${String(h).padStart(2, "0")}:00`))}
          </span>
          <div className="flex flex-1 flex-col gap-1">
            {(byHour[h] ?? []).map((e) => (
              <EventChip key={e.id} e={e} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function Agenda({ anchor, byDay, today }: { anchor: string; byDay: Record<string, CalendarEvent[]>; today: string }) {
  const days = Array.from({ length: 14 }, (_, i) => shiftKey(anchor, i)).filter((k) => byDay[k]?.length);
  if (!days.length) return <EmptyState icon={Timer} title="Nothing in the next two weeks" />;
  return (
    <div className="divide-y divide-line">
      {days.map((k) => {
        const iso = zonedToISO(k, "12:00");
        return (
          <div key={k} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:gap-6">
            <div className={cn("w-32 shrink-0", k === today && "text-brand")}>
              <p className="text-sm font-medium">{k === today ? "Today" : fmtWeekday(iso, "long")}</p>
              <p className="text-xs text-fg-3">{fmtDate(iso)}</p>
            </div>
            <div className="flex flex-1 flex-col gap-1">
              {byDay[k]!.map((e) => (
                <EventChip key={e.id} e={e} />
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
