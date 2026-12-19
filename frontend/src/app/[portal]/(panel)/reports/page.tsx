"use client";

import { BarChart3, Download, Lock } from "@/components/ui/icons";
import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { toast } from "sonner";
import { PageContainer, PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/controls";
import { DatePicker } from "@/components/ui/date-time";
import { Card, CardHeader, EmptyState } from "@/components/ui/display";
import { Select } from "@/components/ui/form";
import { QueryAnalytics } from "@/features/help-desk/query-analytics";
import { departmentName } from "@/features/tasks/indicators";
import { entryMinutes } from "@/features/tasks/time-tracker";
import {
  useNow,
  useScopedUsers,
  useUsersMap,
  useVisibleFollowUps,
  useVisibleQueries,
  useVisibleTasks,
} from "@/hooks/use-data";
import { DEPARTMENTS } from "@shared/config/organization";
import { PRIORITY, TASK_STATUS } from "@shared/constants";
import { endOfMonth, endOfWeek, startOfMonth, startOfWeek } from "date-fns";
import { dayKey, fmtDateTime, keyToNaive, naiveToKey, shiftKey, zonedToISO } from "@shared/dates";
import { isTaskOverdue, isTerminal } from "@shared/domain";
import { formatMinutes } from "@/lib/utils";
import { canAccessPage, canReviewTask, hasPermission } from "@shared/permissions";
import { useAppStore, useCurrentUser } from "@/stores/app-store";

type Range = "today" | "week" | "month" | "custom";

function csvEscape(v: unknown) {
  const raw = String(v ?? "");
  const s = /^[=+@\-\t\r]/.test(raw) ? "'" + raw : raw;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export default function ReportsPage() {
  const me = useCurrentUser();
  const now = useNow(60_000);
  const users = useUsersMap();
  const people = useScopedUsers();
  const tasks = useVisibleTasks({ includeArchived: true });
  const followUps = useVisibleFollowUps();
  const queries = useVisibleQueries();
  const entries = useAppStore((s) => s.timeEntries);
  const [range, setRange] = useState<Range>("month");
  const [from, setFrom] = useState<string>(shiftKey(dayKey(new Date()), -30));
  const [to, setTo] = useState<string>(dayKey(new Date()));
  const [employee, setEmployee] = useState("");
  const [dept, setDept] = useState("");

  const window = useMemo(() => {
    const today = dayKey(now);
    if (range === "today") return [today, today];
    // Calendar week (Monday to Sunday, as in Calendar) and calendar month.
    const day = keyToNaive(today);
    if (range === "week")
      return [naiveToKey(startOfWeek(day, { weekStartsOn: 1 })), naiveToKey(endOfWeek(day, { weekStartsOn: 1 }))];
    if (range === "month") return [naiveToKey(startOfMonth(day)), naiveToKey(endOfMonth(day))];
    return [from, to];
  }, [range, from, to, now]);

  const inWindow = (iso: string) => {
    const k = dayKey(iso);
    return k >= window[0]! && k <= window[1]!;
  };

  const tracked = useMemo(() => {
    const minutes = new Map<string, number>();
    for (const entry of entries) {
      minutes.set(entry.taskId, (minutes.get(entry.taskId) ?? 0) + entryMinutes(entry, now));
    }
    return (id: string) => minutes.get(id) ?? 0;
  }, [entries, now]);
  const data = useMemo(() => {
    const t = tasks.filter(
      (x) => inWindow(x.dueAt) && (!employee || x.assigneeIds.includes(employee)) && (!dept || x.departmentId === dept),
    );
    const completed = t.filter((x) => x.status === "completed");
    const onTime = completed.filter((x) => x.completedAt && x.completedAt <= x.dueAt).length;
    const f = followUps.filter(
      (x) => inWindow(x.scheduledAt) && (!employee || x.relatedUserId === employee || x.ownerId === employee),
    );
    // A follow-up finished before its time still counts as done.
    const fDue = f.filter(
      (x) => x.status === "done" || (x.status !== "cancelled" && new Date(x.snoozedUntil ?? x.scheduledAt) <= now),
    );
    const ids = new Set(t.map((x) => x.id));

    const byDept = Object.values(
      t.reduce<
        Record<
          string,
          { name: string; open: number; completed: number; overdue: number; estimated: number; actual: number }
        >
      >((acc, x) => {
        const k = x.departmentId;
        acc[k] ??= { name: departmentName(k), open: 0, completed: 0, overdue: 0, estimated: 0, actual: 0 };
        if (x.status === "completed") acc[k].completed++;
        else if (!isTerminal(x.status)) acc[k].open++;
        if (isTaskOverdue(x, now)) acc[k].overdue++;
        acc[k].estimated += (x.estimateMinutes ?? 0) / 60;
        acc[k].actual += tracked(x.id) / 60;
        return acc;
      }, {}),
    ).map((d) => ({ ...d, estimated: +d.estimated.toFixed(1), actual: +d.actual.toFixed(1) }));
    return {
      t,
      total: t.length,
      completed: completed.length,
      onTimeRate: completed.length ? Math.round((onTime / completed.length) * 100) : null,
      overdue: t.filter((x) => isTaskOverdue(x, now)).length,
      fuRate: fDue.length ? Math.round((fDue.filter((x) => x.status === "done").length / fDue.length) * 100) : null,
      fuDone: fDue.filter((x) => x.status === "done").length,
      fuDue: fDue.length,
      estimated: t.reduce((s, x) => s + (x.estimateMinutes ?? 0), 0),
      actual: entries.filter((e) => ids.has(e.taskId)).reduce((s, e) => s + entryMinutes(e, now), 0),
      approvals: tasks.filter((x) => x.status === "submitted" && canReviewTask(me, x)).length,
      byDept,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tasks, followUps, entries, window, employee, dept, now, me, tracked]);

  if (!canAccessPage(me, "reports"))
    return (
      <PageContainer>
        <Card>
          <EmptyState icon={Lock} title="Reports are available to managers" />
        </Card>
      </PageContainer>
    );

  const exportCsv = () => {
    const header = [
      "Task",
      "Status",
      "Priority",
      "Department",
      "Assignees",
      "Due",
      "Completed at",
      "Overdue",
      "Estimated (min)",
      "Tracked (min)",
    ];
    const rows = data.t.map((x) => [
      x.title,
      TASK_STATUS[x.status].label,
      PRIORITY[x.priority].label,
      departmentName(x.departmentId),
      x.assigneeIds.map((a) => users[a]?.name).join("; "),
      fmtDateTime(x.dueAt),
      x.completedAt ? fmtDateTime(x.completedAt) : "",
      isTaskOverdue(x, now) ? "Yes" : "No",
      x.estimateMinutes ?? "",
      Math.round(tracked(x.id)),
    ]);
    const csv = [header, ...rows].map((r) => r.map(csvEscape).join(",")).join("\n");
    const blob = new Blob([`﻿${csv}`], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `teamflow-tasks-${window[0]}-to-${window[1]}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
    toast.success(`Exported ${rows.length} tasks`, { description: "Private queries are excluded." });
  };

  const tiles: [string, string | number, string?][] = [
    ["Total assigned tasks", data.total],
    ["Completed", data.completed],
    ["On-time completion", data.onTimeRate === null ? "—" : `${data.onTimeRate}%`],
    ["Overdue", data.overdue],
    ["Follow-up completion", data.fuRate === null ? "—" : `${data.fuRate}%`, `${data.fuDone} of ${data.fuDue} due`],
    ["Estimated vs tracked", `${formatMinutes(data.estimated)} / ${formatMinutes(data.actual)}`],
    ["Pending approvals", data.approvals],
  ];

  return (
    <PageContainer>
      <PageHeader
        title="Reports"
        description="Aggregate indicators for planning — not employee rankings."
        actions={
          <Button variant="secondary" onClick={exportCsv}>
            <Download /> Export CSV
          </Button>
        }
      />
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <Segmented
          value={range}
          onChange={setRange}
          options={[
            { value: "today", label: "Today" },
            { value: "week", label: "This week" },
            { value: "month", label: "This month" },
            { value: "custom", label: "Custom" },
          ]}
        />
        {range === "custom" && (
          <>
            <div className="w-44">
              <DatePicker value={from} onChange={setFrom} />
            </div>
            <span className="text-fg-3">→</span>
            <div className="w-44">
              <DatePicker value={to} onChange={setTo} />
            </div>
          </>
        )}
        <div className="w-44">
          <Select
            value={employee}
            onChange={(e) => setEmployee(e.target.value)}
            className="h-9 text-[13px]"
            aria-label="Employee"
          >
            <option value="">All employees</option>
            {people.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="w-48">
          <Select
            value={dept}
            onChange={(e) => setDept(e.target.value)}
            className="h-9 text-[13px]"
            aria-label="Department"
          >
            <option value="">All departments</option>
            {DEPARTMENTS.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </Select>
        </div>
        <span className="text-xs text-fg-3">Workspace follows the switcher in the top bar.</span>
      </div>

      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
        {tiles.map(([label, value, hint]) => (
          <Card key={label} className="p-4">
            <p className="text-[22px] font-medium tabular-nums tracking-tight">{value}</p>
            <p className="text-xs text-fg-2">{label}</p>
            {hint && <p className="text-[11px] text-fg-3">{hint}</p>}
          </Card>
        ))}
      </div>

      <div className="mb-5 grid gap-5 xl:grid-cols-2">
        <Card>
          <CardHeader
            title="Department workload"
            icon={BarChart3}
            description="Open, completed and overdue tasks in range"
          />
          <div className="h-[280px] p-4">
            {data.byDept.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.byDept} margin={{ left: -16, right: 8 }}>
                  <CartesianGrid vertical={false} stroke="var(--border)" />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 11, fill: "var(--fg-2)" }}
                    axisLine={false}
                    tickLine={false}
                    interval={0}
                    angle={-18}
                    textAnchor="end"
                    height={54}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: "var(--fg-3)" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: "var(--hover)" }}
                    contentStyle={{
                      borderRadius: 10,
                      border: "1px solid var(--border)",
                      background: "var(--surface)",
                      fontSize: 12,
                    }}
                  />
                  <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="open" name="Open" stackId="a" fill="var(--fg)" />
                  <Bar dataKey="completed" name="Completed" stackId="a" fill="var(--success)" />
                  <Bar dataKey="overdue" name="Overdue" fill="var(--brand)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <EmptyState compact icon={BarChart3} title="No tasks in this range" />
            )}
          </div>
        </Card>
        <Card>
          <CardHeader
            title="Estimated vs tracked hours"
            icon={BarChart3}
            description="Tracked time comes from voluntary timers"
          />
          <div className="h-[280px] p-4">
            {data.byDept.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.byDept} margin={{ left: -16, right: 8 }}>
                  <CartesianGrid vertical={false} stroke="var(--border)" />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 11, fill: "var(--fg-2)" }}
                    axisLine={false}
                    tickLine={false}
                    interval={0}
                    angle={-18}
                    textAnchor="end"
                    height={54}
                  />
                  <YAxis tick={{ fontSize: 11, fill: "var(--fg-3)" }} axisLine={false} tickLine={false} unit="h" />
                  <Tooltip
                    cursor={{ fill: "var(--hover)" }}
                    contentStyle={{
                      borderRadius: 10,
                      border: "1px solid var(--border)",
                      background: "var(--surface)",
                      fontSize: 12,
                    }}
                  />
                  <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="estimated" name="Estimated" fill="var(--border-strong)" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="actual" name="Tracked" fill="var(--fg)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <EmptyState compact icon={BarChart3} title="No tasks in this range" />
            )}
          </div>
        </Card>
      </div>

      {hasPermission(me, "reports.helpdesk") && <QueryAnalytics queries={queries} now={now} />}
      <p className="mt-4 text-xs text-fg-3">
        Range: {fmtDateTime(zonedToISO(window[0]!, "00:00"))} → {fmtDateTime(zonedToISO(window[1]!, "23:59"))}.
        Production reports should be aggregated on the server.
      </p>
    </PageContainer>
  );
}
