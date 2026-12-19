"use client";
import { PushPrompt } from "@/features/notifications/push-toggle";

import {
  AlertOctagon,
  Ban,
  ClipboardCheck,
  Flame,
  ListTodo,
  MessageSquareLock,
  Plus,
  Siren,
  Timer,
  Users,
  type AppIcon,
} from "@/components/ui/icons";
import { useMemo } from "react";
import { byAssignee } from "@/lib/indexes";
import { PanelLink as Link } from "@/lib/panel-navigation";
import { usePanelRouter } from "@/lib/panel-navigation";
import { toast } from "sonner";
import { PageContainer } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Avatar, Card, CardHeader, EmptyState } from "@/components/ui/display";
import { departmentName, PriorityBadge } from "@/features/tasks/indicators";
import {
  useNow,
  useScopedUsers,
  useUsersMap,
  useVisibleFollowUps,
  useVisibleQueries,
  useVisibleTasks,
} from "@/hooks/use-data";
import { WORKSPACES } from "@shared/config/organization";
import { PRIORITY, QUERY_STATUS } from "@shared/constants";
import { dayKey, fmtDate, fmtRelativeDateTime, fmtTime, greeting, timeAgo } from "@shared/dates";
import {
  followUpBucket,
  followUpDueAt,
  isQueryOpen,
  isQueryUnanswered,
  isTaskOverdue,
  isTerminal,
} from "@shared/domain";
import { cn, pluralize } from "@/lib/utils";
import { canReviewTask, isSuperAdmin } from "@shared/permissions";
import { useAppStore, useCurrentUser } from "@/stores/app-store";
import { useUI } from "@/stores/ui-store";
import type { Priority, User } from "@shared/types";
import { FollowUpTimeline, MetricCard, QuickNotesWidget } from "./widgets";

interface AttentionItem {
  id: string;
  icon: AppIcon;
  tone: string;
  kind: string;
  title: string;
  person?: User;
  at: string;
  priority: Priority;
  rank: number;
  action: { label: string; run: () => void };
}

export function AdminDashboard() {
  const me = useCurrentUser();
  const now = useNow(30_000);
  const router = usePanelRouter();
  const ui = useUI.getState;
  const users = useUsersMap();
  const scope = useAppStore((s) => s.workspace);
  const completeFollowUp = useAppStore((s) => s.completeFollowUp);
  const tasks = useVisibleTasks();
  const followUps = useVisibleFollowUps();
  const queries = useVisibleQueries();
  const admin = isSuperAdmin(me);
  const pendingRegistrations = useAppStore((s) => s.registrationRequests.length);
  const team = useScopedUsers().filter(
    (u) =>
      u.status === "active" &&
      u.role !== "super_admin" &&
      (admin || me.managedDepartmentIds.includes(u.departmentId) || u.id === me.id),
  );

  const today = dayKey(now);
  const { open, overdue, todaysFollowUps, approvals, newQueries, attention } = useMemo(() => {
    const open = tasks.filter((t) => !isTerminal(t.status));
    const overdue = open.filter((t) => isTaskOverdue(t, now));
    const todaysFollowUps = followUps.filter(
      (f) => f.status === "pending" && (dayKey(followUpDueAt(f)) === today || followUpBucket(f, now) === "overdue"),
    );
    const approvals = tasks.filter((t) => t.status === "submitted" && canReviewTask(me, t));
    const newQueries = admin ? queries.filter((q) => isQueryOpen(q) && (q.status === "new" || q.unreadForAdmin)) : [];
    const blocked = open.filter((t) => t.status === "blocked");
    const items: AttentionItem[] = [];
    for (const t of overdue)
      items.push({
        id: `o-${t.id}`,
        icon: AlertOctagon,
        tone: "bg-brand-soft text-brand",
        kind: "Overdue task",
        title: t.title,
        person: users[t.assigneeIds[0]!],
        at: t.dueAt,
        priority: t.priority,
        rank: 0 + PRIORITY[t.priority].rank * 0.1,
        action: { label: "Open", run: () => ui().openTask(t.id) },
      });
    for (const f of followUps.filter((x) => x.status === "pending")) {
      const due = followUpDueAt(f);
      const mins = (new Date(due).getTime() - now.getTime()) / 60000;
      if (mins > 120) continue;
      items.push({
        id: `f-${f.id}`,
        icon: Timer,
        tone: mins < 0 ? "bg-brand-soft text-brand" : "bg-warning-soft text-warning",
        kind: mins < 0 ? "Missed follow-up" : "Follow-up soon",
        title: f.title,
        person: f.relatedUserId ? users[f.relatedUserId] : undefined,
        at: due,
        priority: f.priority,
        rank: mins < 0 ? 1 : 3 + mins / 1000,
        action: {
          label: "Complete",
          run: () => {
            completeFollowUp(f.id);
            toast.success("Follow-up completed");
          },
        },
      });
    }
    if (admin)
      for (const q of queries.filter((x) => isQueryUnanswered(x)))
        items.push({
          id: `q-${q.id}`,
          icon: MessageSquareLock,
          tone: "bg-brand-soft text-brand",
          kind: "Unanswered private query",
          title: q.title,
          person: users[q.employeeId],
          at: q.createdAt,
          priority: q.priority,
          rank: 1.5 + PRIORITY[q.priority].rank * 0.1,
          action: { label: "Reply", run: () => router.push(`/help-desk?q=${q.id}`) },
        });
    for (const t of approvals)
      items.push({
        id: `a-${t.id}`,
        icon: ClipboardCheck,
        tone: "bg-[#f1ebfe] text-[#6d28d9] dark:bg-[#7c3aed]/20 dark:text-[#c4b5fd]",
        kind: "Pending approval",
        title: t.title,
        person: users[t.submissions.at(-1)?.submittedBy ?? t.assigneeIds[0]!],
        at: t.submissions.at(-1)?.submittedAt ?? t.updatedAt,
        priority: t.priority,
        rank: 2 + PRIORITY[t.priority].rank * 0.1,
        action: { label: "Review", run: () => ui().setReviewTask(t.id) },
      });
    for (const t of blocked)
      items.push({
        id: `b-${t.id}`,
        icon: Ban,
        tone: "bg-error-soft text-error",
        kind: "Blocked task",
        title: t.title,
        person: users[t.assigneeIds[0]!],
        at: t.dueAt,
        priority: t.priority,
        rank: 2.5,
        action: { label: "Unblock", run: () => ui().openTask(t.id) },
      });
    for (const t of open.filter(
      (x) => x.priority === "urgent" && !isTaskOverdue(x, now) && dayKey(x.dueAt) === today && x.status !== "submitted",
    ))
      items.push({
        id: `u-${t.id}`,
        icon: Flame,
        tone: "bg-brand-soft text-brand",
        kind: "Urgent · due today",
        title: t.title,
        person: users[t.assigneeIds[0]!],
        at: t.dueAt,
        priority: t.priority,
        rank: 2.2,
        action: { label: "Open", run: () => ui().openTask(t.id) },
      });
    const attention = items.sort((a, b) => a.rank - b.rank || a.at.localeCompare(b.at));
    return { open, overdue, todaysFollowUps, approvals, newQueries, attention };
  }, [tasks, followUps, queries, now, me, today, admin, users, completeFollowUp, ui, router]);
  const wsName = scope === "all" ? "All Workspaces" : WORKSPACES.find((w) => w.id === scope)?.name;

  const summary = [
    todaysFollowUps.length && pluralize(todaysFollowUps.length, "follow-up"),
    overdue.length && `${overdue.length} overdue`,
    approvals.length && pluralize(approvals.length, "approval"),
    newQueries.length && pluralize(newQueries.length, "new query", "new queries"),
  ].filter(Boolean);

  return (
    <PageContainer>
      {/* Welcome */}
      <section className="bg-welcome relative mb-5 overflow-hidden rounded-[20px] border border-line p-5 shadow-card sm:p-6">
        <div className="pointer-events-none absolute -right-16 -top-20 size-64 rounded-full bg-[radial-gradient(circle,rgba(229,30,37,0.10),transparent_65%)]" />
        <div className="relative flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-[13px] text-fg-2">
              {fmtDate(now, "long")} · {wsName}
            </p>
            <h1 className="mt-1 text-[26px] font-medium leading-tight tracking-[-0.02em] sm:text-[28px]">
              {greeting(now)}, {me.name}.
            </h1>
            <p className="mt-1 text-sm text-fg-2">
              {summary.length ? (
                <>
                  Here&apos;s what needs your attention today:{" "}
                  <span className="font-medium text-fg">{summary.join(" · ")}</span>.
                </>
              ) : (
                "Everything is on track. Nice work."
              )}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => ui().openFollowUpForm()}>
              <Timer /> Add follow-up
            </Button>
            <Button variant="primary" onClick={() => ui().openTaskForm()}>
              <Plus /> Create task
            </Button>
          </div>
        </div>
      </section>
      <PushPrompt dashboard />

      {admin && pendingRegistrations > 0 && (
        <Link
          href="/team"
          className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-line bg-surface p-4 text-sm font-medium hover:bg-hover"
        >
          <span className="flex items-center gap-2">
            <Users className="size-5 shrink-0" /> {pluralize(pendingRegistrations, "employee registration request")}
          </span>
          <span className="shrink-0 text-brand">Review</span>
        </Link>
      )}
      {/* Metrics */}
      <section
        className={cn("mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3", admin ? "xl:grid-cols-5" : "xl:grid-cols-4")}
        aria-label="Summary"
      >
        <MetricCard label="Active tasks" value={open.length} href="/tasks" icon={ListTodo} tone="info" />
        <MetricCard
          label="Today's follow-ups"
          value={todaysFollowUps.length}
          href="/follow-ups?view=today"
          icon={Timer}
          tone="warning"
        />
        <MetricCard
          label="Overdue tasks"
          value={overdue.length}
          href="/tasks?status=overdue"
          icon={AlertOctagon}
          tone="brand"
        />
        <MetricCard
          label="Pending approvals"
          value={approvals.length}
          href="/approvals"
          icon={ClipboardCheck}
          tone="violet"
        />
        {admin && (
          <MetricCard
            label="New employee queries"
            value={newQueries.length}
            href="/help-desk?folder=new"
            icon={MessageSquareLock}
            tone="brand"
          />
        )}
      </section>

      <div className="grid gap-5 xl:grid-cols-[1.35fr_1fr]">
        <div className="flex min-w-0 flex-col gap-5">
          {/* Attention centre */}
          <Card>
            <CardHeader
              title="Today's attention centre"
              icon={Siren}
              count={attention.length}
              description="Most important first"
            />
            <div className="p-2 sm:p-3">
              {attention.length === 0 ? (
                <EmptyState
                  compact
                  icon={Siren}
                  title="Nothing needs attention"
                  description="No overdue work, missed follow-ups or waiting approvals."
                />
              ) : (
                <ul className="flex flex-col">
                  {attention.slice(0, 8).map((a) => (
                    <li
                      key={a.id}
                      className="flex items-center gap-3 rounded-[12px] px-2 py-2.5 hover:bg-hover/70 sm:px-3"
                    >
                      <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-[10px]", a.tone)}>
                        <a.icon className="size-[18px]" aria-hidden />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-medium uppercase tracking-wide text-fg-3">{a.kind}</p>
                        <p className="truncate text-sm font-medium">{a.title}</p>
                        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-fg-2">
                          {a.person && (
                            <span className="inline-flex items-center gap-1">
                              <Avatar user={a.person} size={16} /> {a.person.name}
                            </span>
                          )}
                          <span className="tabular-nums">{fmtRelativeDateTime(a.at, now)}</span>
                        </p>
                      </div>
                      <PriorityBadge priority={a.priority} className="hidden sm:inline-flex" />
                      <Button
                        size="sm"
                        variant={a.rank < 2 ? "dark" : "secondary"}
                        onClick={a.action.run}
                        className="shrink-0"
                      >
                        {a.action.label}
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>

          <TeamOverview team={team} now={now} />
        </div>

        <div className="flex min-w-0 flex-col gap-5">
          <FollowUpTimeline followUps={followUps} now={now} limit={8} />
          {admin && <HelpDeskPreview />}
          <QuickNotesWidget />
        </div>
      </div>
    </PageContainer>
  );
}

function TeamOverview({ team, now }: { team: User[]; now: Date }) {
  const tasks = useVisibleTasks();
  const router = usePanelRouter();
  const me = useCurrentUser();
  if (isSuperAdmin(me) && !team.length) {
    return (
      <Card className="px-4">
        <EmptyState
          icon={Users}
          title="Invite your first employee"
          description="Open Team Members to share the registration form or invite an employee directly."
          action={
            <Button asChild variant="primary">
              <Link href="/team">Open Team Members</Link>
            </Button>
          }
        />
      </Card>
    );
  }
  const rows = team.map((u) => {
    const mine = byAssignee(tasks).get(u.id) ?? [];
    const open = mine.filter((t) => !isTerminal(t.status));
    return {
      u,
      assigned: open.length,
      progress: open.filter((t) => t.status === "in_progress" || t.status === "revision").length,
      overdue: open.filter((t) => isTaskOverdue(t, now)).length,
      blocked: open.filter((t) => t.status === "blocked").length,
    };
  });
  const max = Math.max(4, ...rows.map((r) => r.assigned));
  return (
    <Card>
      <CardHeader
        title="Team overview"
        icon={Users}
        description="Workload from assigned tasks · activity is self-reported"
        action={
          <Link
            href="/team"
            className="rounded-lg px-2 py-1 text-xs font-medium text-fg-2 hover:bg-hover hover:text-fg"
          >
            Team
          </Link>
        }
      />
      <div className="scrollbar-thin overflow-x-auto p-2 sm:p-3">
        <table className="w-full min-w-[620px] text-left text-[13px]">
          <thead>
            <tr className="text-xs text-fg-3">
              <th className="px-3 py-2 font-medium">Employee</th>
              <th className="px-2 py-2 text-center font-medium">Open</th>
              <th className="px-2 py-2 text-center font-medium">In progress</th>
              <th className="px-2 py-2 text-center font-medium">Overdue</th>
              <th className="px-2 py-2 text-center font-medium">Blocked</th>
              <th className="px-3 py-2 font-medium">Workload</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr
                key={r.u.id}
                onClick={() => router.push(`/team?member=${r.u.id}`)}
                className="cursor-pointer border-t border-line/70 hover:bg-hover/60"
              >
                <td className="px-3 py-2.5">
                  <div className="flex items-center gap-2.5">
                    <Avatar user={r.u} size={32} />
                    <div className="min-w-0">
                      <p className="font-medium">{r.u.name}</p>
                      <p className="truncate text-xs text-fg-3">
                        {departmentName(r.u.departmentId)}
                        {r.u.reportedActivity && <span className="text-fg-2"> · {r.u.reportedActivity}</span>}
                        {r.u.reportedActivityAt && <span> ({timeAgo(r.u.reportedActivityAt, now)})</span>}
                      </p>
                    </div>
                  </div>
                </td>
                <td className="px-2 text-center tabular-nums">{r.assigned}</td>
                <td className="px-2 text-center tabular-nums">{r.progress}</td>
                <td className={cn("px-2 text-center tabular-nums", r.overdue > 0 && "font-semibold text-brand")}>
                  {r.overdue}
                </td>
                <td className={cn("px-2 text-center tabular-nums", r.blocked > 0 && "font-semibold text-error")}>
                  {r.blocked}
                </td>
                <td className="px-3">
                  <div className="flex items-center gap-2">
                    <div className="h-1.5 w-24 overflow-hidden rounded-full bg-hover">
                      <div
                        className={cn("h-full rounded-full", r.assigned / max > 0.75 ? "bg-warning" : "bg-ink")}
                        style={{ width: `${Math.min(100, (r.assigned / max) * 100)}%` }}
                      />
                    </div>
                    <span className="text-xs text-fg-3">
                      {r.assigned / max > 0.75 ? "High" : r.assigned / max > 0.4 ? "Balanced" : "Light"}
                    </span>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function HelpDeskPreview() {
  const queries = useVisibleQueries();
  const users = useUsersMap();
  const openQ = queries.filter(isQueryOpen);
  const stats = [
    { label: "New", value: openQ.filter((q) => q.status === "new").length, href: "/help-desk?folder=new" },
    { label: "Unanswered", value: openQ.filter(isQueryUnanswered).length, href: "/help-desk?folder=unanswered" },
    { label: "Urgent", value: openQ.filter((q) => q.priority === "urgent").length, href: "/help-desk?folder=urgent" },
    {
      label: "Awaiting resolution",
      value: openQ.filter((q) => ["assigned", "in_progress"].includes(q.status)).length,
      href: "/help-desk?folder=in_progress",
    },
  ];
  const recent = [...openQ].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 3);
  return (
    <Card className="overflow-hidden">
      <CardHeader
        title="Private help desk"
        icon={MessageSquareLock}
        description="Confidential — visible only to you"
        action={
          <Button asChild size="sm" variant="dark">
            <Link href="/help-desk">Open</Link>
          </Button>
        }
      />
      <div className="grid grid-cols-4 gap-2 px-4 pt-3 sm:px-5">
        {stats.map((s) => (
          <Link
            key={s.label}
            href={s.href}
            className="rounded-[12px] bg-surface-2 p-2.5 text-center transition-colors hover:bg-hover"
          >
            <p className={cn("text-xl font-medium tabular-nums", s.label === "Urgent" && s.value > 0 && "text-brand")}>
              {s.value}
            </p>
            <p className="text-[11px] leading-tight text-fg-3">{s.label}</p>
          </Link>
        ))}
      </div>
      <ul className="flex flex-col p-2 sm:p-3">
        {recent.map((q) => (
          <li key={q.id}>
            <Link
              href={`/help-desk?q=${q.id}`}
              className="flex items-center gap-3 rounded-[12px] px-2 py-2 hover:bg-hover"
            >
              <Avatar user={users[q.employeeId]} size={30} />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 truncate text-[13px] font-medium">
                  {q.unreadForAdmin && <span className="size-1.5 shrink-0 rounded-full bg-brand" />}
                  {q.title}
                </p>
                <p className="text-xs text-fg-3">
                  {users[q.employeeId]?.name} · {q.category} · {fmtTime(q.createdAt)}
                </p>
              </div>
              <span className={cn("rounded-full px-2 text-[11px] font-medium leading-5", QUERY_STATUS[q.status].tone)}>
                {QUERY_STATUS[q.status].label}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}
