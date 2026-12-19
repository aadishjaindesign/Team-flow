"use client";
import { PushPrompt } from "@/features/notifications/push-toggle";

import {
  AlarmClock,
  Bell,
  CalendarClock,
  CheckSquare,
  CircleDot,
  MessageSquareLock,
  NotebookPen,
  Pause,
  RotateCcw,
  Send,
  Square,
  Wrench,
} from "@/components/ui/icons";
import { PanelLink as Link } from "@/lib/panel-navigation";
import { useState } from "react";
import { toast } from "sonner";
import { PageContainer } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, EmptyState } from "@/components/ui/display";
import { NotificationItem } from "@/features/notifications/notification-item";
import { TaskListRow } from "@/features/tasks/task-list";
import {
  useMyNotifications,
  useMyTasks,
  useNow,
  useRunningTimer,
  useVisibleFollowUps,
  useVisibleQueries,
} from "@/hooks/use-data";
import { QUERY_STATUS } from "@shared/constants";
import { dayKey, fmtDate, fmtRelativeDateTime, greeting, shiftKey, timeAgo } from "@shared/dates";
import { followUpBucket, followUpDueAt, isTaskOverdue, isTerminal } from "@shared/domain";
import { cn, formatDuration } from "@/lib/utils";
import { useAppStore, useCurrentUser } from "@/stores/app-store";
import { useUI } from "@/stores/ui-store";
import { FollowUpCard } from "@/features/follow-ups/follow-up-card";

export function EmployeeDashboard() {
  const me = useCurrentUser();
  const now = useNow(30_000);
  const ui = useUI.getState;
  const myTasks = useMyTasks();
  const followUps = useVisibleFollowUps().filter(
    (f) =>
      f.status === "pending" && (f.ownerId === me.id || f.relatedUserId === me.id || f.recipientIds.includes(me.id)),
  );
  const queries = useVisibleQueries().filter((q) => q.employeeId === me.id);
  const notifications = useMyNotifications();
  const today = dayKey(now);
  const open = myTasks.filter((t) => !isTerminal(t.status));
  const todayTasks = open.filter((t) => dayKey(t.dueAt) <= today).sort((a, b) => a.dueAt.localeCompare(b.dueAt));
  const upcoming = open
    .filter((t) => dayKey(t.dueAt) > today && dayKey(t.dueAt) <= shiftKey(today, 7))
    .sort((a, b) => a.dueAt.localeCompare(b.dueAt));
  const revisions = open.filter((t) => t.status === "revision");
  const overdueCount = open.filter((t) => isTaskOverdue(t, now)).length;

  const submitWork = () => {
    const candidates = open.filter((t) => ["in_progress", "revision", "todo"].includes(t.status));
    if (candidates.length === 1) ui().setSubmitWork(candidates[0]!.id);
    else if (candidates.length) {
      const first = candidates.sort((a, b) => a.dueAt.localeCompare(b.dueAt))[0]!;
      ui().openTask(first.id);
      toast("Pick the task you finished", { description: "Use “Submit work” inside the task." });
    } else toast("No open tasks to submit");
  };

  return (
    <PageContainer className="max-w-[1280px]">
      <section className="bg-welcome relative mb-5 overflow-hidden rounded-[20px] border border-line p-5 shadow-card sm:p-6">
        <p className="text-[13px] text-fg-2">{fmtDate(now, "long")}</p>
        <h1 className="mt-1 text-[26px] font-medium leading-tight tracking-[-0.02em]">
          {greeting(now)}, {me.name}.
        </h1>
        <p className="mt-1 text-sm text-fg-2">
          You have{" "}
          <span className="font-medium text-fg">
            {todayTasks.length} task{todayTasks.length === 1 ? "" : "s"} due today
          </span>
          {overdueCount > 0 && <span className="font-medium text-brand"> ({overdueCount} overdue)</span>}
          {followUps.length > 0 && (
            <>
              {" "}
              and {followUps.length} follow-up{followUps.length === 1 ? "" : "s"}
            </>
          )}
          .
        </p>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <Button variant="primary" size="lg" onClick={() => ui().openQueryForm()} className="sm:order-first">
            <MessageSquareLock /> Ask Admin
          </Button>
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <Button variant="secondary" onClick={submitWork}>
              <Send /> Submit work
            </Button>
            <Button
              variant="secondary"
              onClick={() => ui().openQueryForm({ category: "Technical Issue", priority: "high" })}
            >
              <Wrench /> Report an issue
            </Button>
            <Button variant="secondary" onClick={() => ui().openReminderForm()}>
              <AlarmClock /> Reminder
            </Button>
            <Button variant="secondary" onClick={() => ui().openNoteForm()}>
              <NotebookPen /> Quick note
            </Button>
          </div>
        </div>
      </section>
      <PushPrompt dashboard />

      <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
        <div className="flex min-w-0 flex-col gap-5">
          <RunningTimerCard />

          <Card className="overflow-hidden">
            <CardHeader
              title="My tasks today"
              icon={CheckSquare}
              count={todayTasks.length}
              action={
                <Link
                  href="/my-tasks"
                  className="rounded-lg px-2 py-1 text-xs font-medium text-fg-2 hover:bg-hover hover:text-fg"
                >
                  All my tasks
                </Link>
              }
            />
            <div className="mt-3 border-t border-line">
              {todayTasks.length ? (
                todayTasks.map((t) => <TaskListRow key={t.id} task={t} now={now} showAssignees={false} />)
              ) : (
                <EmptyState
                  compact
                  icon={CheckSquare}
                  title="Nothing due today"
                  description="Enjoy the breathing room — check upcoming deadlines below."
                />
              )}
            </div>
          </Card>

          {revisions.length > 0 && (
            <Card className="overflow-hidden border-warning/30">
              <CardHeader title="Pending revisions" icon={RotateCcw} count={revisions.length} />
              <div className="mt-3 border-t border-line">
                {revisions.map((t) => (
                  <TaskListRow key={t.id} task={t} now={now} showAssignees={false} />
                ))}
              </div>
            </Card>
          )}

          <Card className="overflow-hidden">
            <CardHeader
              title="Upcoming deadlines"
              icon={CalendarClock}
              count={upcoming.length}
              description="Next 7 days"
            />
            <div className="mt-3 border-t border-line">
              {upcoming.length ? (
                upcoming.map((t) => <TaskListRow key={t.id} task={t} now={now} showAssignees={false} />)
              ) : (
                <EmptyState compact icon={CalendarClock} title="No upcoming deadlines" />
              )}
            </div>
          </Card>
        </div>

        <div className="flex min-w-0 flex-col gap-5">
          <ActivityStatusCard />

          <Card>
            <CardHeader title="My follow-ups" icon={AlarmClock} count={followUps.length} />
            <div className="flex flex-col gap-2 p-4 sm:px-5">
              {followUps.length ? (
                followUps
                  .sort((a, b) => followUpDueAt(a).localeCompare(followUpDueAt(b)))
                  .slice(0, 5)
                  .map((f) => (
                    <FollowUpCard key={f.id} f={f} now={now} compact showDate={followUpBucket(f, now) !== "today"} />
                  ))
              ) : (
                <EmptyState compact icon={AlarmClock} title="No follow-ups for you" />
              )}
            </div>
          </Card>

          <Card>
            <CardHeader
              title="My queries"
              icon={MessageSquareLock}
              description="Private conversations with the Super Admin"
              action={
                <Link
                  href="/help-desk"
                  className="rounded-lg px-2 py-1 text-xs font-medium text-fg-2 hover:bg-hover hover:text-fg"
                >
                  View all
                </Link>
              }
            />
            <ul className="flex flex-col p-2 sm:p-3">
              {queries.length === 0 && (
                <EmptyState
                  compact
                  icon={MessageSquareLock}
                  title="No queries yet"
                  description="Stuck or need something? Ask the admin privately."
                  action={
                    <Button size="sm" variant="soft" onClick={() => ui().openQueryForm()}>
                      Ask Admin
                    </Button>
                  }
                />
              )}
              {queries.slice(0, 4).map((q) => (
                <li key={q.id}>
                  <Link
                    href={`/help-desk?q=${q.id}`}
                    className="flex items-center gap-3 rounded-[12px] px-2 py-2 hover:bg-hover"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1.5 truncate text-[13px] font-medium">
                        {q.unreadForEmployee && (
                          <span className="size-1.5 shrink-0 rounded-full bg-brand" aria-label="New reply" />
                        )}
                        {q.title}
                      </p>
                      <p className="text-xs text-fg-3">
                        {q.code} · updated {timeAgo(q.updatedAt, now)}
                      </p>
                    </div>
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-2 text-[11px] font-medium leading-5",
                        QUERY_STATUS[q.status].tone,
                      )}
                    >
                      {QUERY_STATUS[q.status].label}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>

          <Card>
            <CardHeader
              title="Notifications"
              icon={Bell}
              action={
                <Link
                  href="/notifications"
                  className="rounded-lg px-2 py-1 text-xs font-medium text-fg-2 hover:bg-hover hover:text-fg"
                >
                  View all
                </Link>
              }
            />
            <div className="p-2">
              {notifications.length ? (
                notifications.slice(0, 4).map((n) => <NotificationItem key={n.id} n={n} compact />)
              ) : (
                <EmptyState compact icon={Bell} title="You're all caught up" />
              )}
            </div>
          </Card>
        </div>
      </div>
    </PageContainer>
  );
}

function RunningTimerCard() {
  const running = useRunningTimer();
  const task = useAppStore((s) => (running ? s.tasks.find((t) => t.id === running.taskId) : undefined));
  const pause = useAppStore((s) => s.pauseTimer);
  const stop = useAppStore((s) => s.stopTimer);
  const openTask = useUI((s) => s.openTask);
  const now = useNow(1000);
  if (!running || !task) return null;
  return (
    <div className="flex items-center gap-4 rounded-[16px] bg-ink p-4 text-ink-fg shadow-card">
      <span className="relative flex size-10 shrink-0 items-center justify-center rounded-full bg-brand">
        <CircleDot className="size-5 text-white" />
        <span className="absolute inset-0 animate-ping rounded-full bg-brand/40" />
      </span>
      <button onClick={() => openTask(task.id)} className="min-w-0 flex-1 text-left">
        <p className="text-xs opacity-70">Timer running</p>
        <p className="line-clamp-2 text-sm font-medium">{task.title}</p>
      </button>
      <p className="text-lg font-medium tabular-nums sm:text-xl">
        {formatDuration(now.getTime() - new Date(running.startedAt).getTime())}
      </p>
      <div className="flex gap-1">
        <button
          onClick={() => pause(task.id)}
          className="flex size-9 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
          aria-label="Pause timer"
        >
          <Pause className="size-4" />
        </button>
        <button
          onClick={() => {
            stop(task.id);
            toast.success("Timer stopped");
          }}
          className="flex size-9 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
          aria-label="Stop timer"
        >
          <Square className="size-4" />
        </button>
      </div>
    </div>
  );
}

/** Optional, voluntary status — never collected automatically. */
function ActivityStatusCard() {
  const me = useCurrentUser();
  const setActivity = useAppStore((s) => s.setReportedActivity);
  const [text, setText] = useState(me.reportedActivity ?? "");
  return (
    <Card className="p-4 sm:p-5">
      <p className="text-[13px] font-medium">What are you working on?</p>
      <p className="text-xs text-fg-3">
        Optional. Shared with your manager on the team overview
        {me.reportedActivityAt ? ` · updated ${fmtRelativeDateTime(me.reportedActivityAt)}` : ""}.
      </p>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setActivity(text);
          toast.success(text.trim() ? "Status shared" : "Status cleared");
        }}
      >
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="e.g. Editing testimonial reel"
          className="h-9 flex-1 rounded-[10px] border border-line bg-surface px-3 text-[13px] focus:border-brand focus:outline-none"
          aria-label="Current activity"
        />
        <Button type="submit" size="sm" variant="secondary" className="h-9">
          Share
        </Button>
      </form>
    </Card>
  );
}
