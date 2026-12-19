"use client";

import { CalendarDays, ListOrdered, Plus, Search, Timer, X } from "@/components/ui/icons";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { PageContainer, PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/controls";
import { DatePicker } from "@/components/ui/date-time";
import { Card, EmptyState } from "@/components/ui/display";
import { Select } from "@/components/ui/form";
import { CalendarView } from "@/features/calendar/calendar-view";
import { FollowUpCard } from "@/features/follow-ups/follow-up-card";
import { useNow, useScopedUsers, useVisibleFollowUps } from "@/hooks/use-data";
import { PRIORITY } from "@shared/constants";
import { dayKey, fmtDate, fmtWeekday, relativeDay } from "@shared/dates";
import { followUpBucket, followUpDueAt } from "@shared/domain";
import { hasPermission } from "@shared/permissions";
import { useCurrentUser } from "@/stores/app-store";
import { useUI } from "@/stores/ui-store";
import type { FollowUp, Priority } from "@shared/types";

type Tab = "today" | "upcoming" | "overdue" | "completed" | "all";

export default function FollowUpsPage() {
  const me = useCurrentUser();
  const now = useNow(15_000);
  const params = useSearchParams();
  const all = useVisibleFollowUps();
  const people = useScopedUsers();
  const { openFollowUpForm, openFollowUp } = useUI.getState();
  const [tab, setTab] = useState<Tab>((params.get("view") as Tab) || "today");
  const [mode, setMode] = useState<"timeline" | "calendar">("timeline");
  const [q, setQ] = useState("");
  const [person, setPerson] = useState("");
  const [priority, setPriority] = useState<Priority | "">("");
  const [date, setDate] = useState<string>();

  useEffect(() => {
    const focus = params.get("focus");
    if (focus) openFollowUp(focus);
  }, [params, openFollowUp]);

  const counts = useMemo(() => {
    const c = { today: 0, upcoming: 0, overdue: 0, completed: 0, all: all.length };
    for (const f of all) {
      const b = followUpBucket(f, now);
      if (b === "today") c.today++;
      else if (b === "upcoming") c.upcoming++;
      else if (b === "overdue") c.overdue++;
      else if (b === "done") c.completed++;
    }
    return c;
  }, [all, now]);

  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    return all
      .filter((f) => {
        const b = followUpBucket(f, now);
        if (
          tab === "today" &&
          b !== "today" &&
          b !== "overdue" &&
          !(b === "done" && dayKey(followUpDueAt(f)) === dayKey(now))
        )
          return false;
        if (tab === "upcoming" && b !== "upcoming") return false;
        if (tab === "overdue" && b !== "overdue") return false;
        if (tab === "completed" && b !== "done") return false;
        if (person && f.relatedUserId !== person && f.ownerId !== person) return false;
        if (priority && f.priority !== priority) return false;
        if (date && dayKey(followUpDueAt(f)) !== date) return false;
        if (
          term &&
          !`${f.title} ${f.description ?? ""} ${f.relatedPersonName ?? ""} ${f.clientName ?? ""}`
            .toLowerCase()
            .includes(term)
        )
          return false;
        return true;
      })
      .sort((a, b) => {
        if (tab === "completed") return (b.completedAt ?? "").localeCompare(a.completedAt ?? "");
        // Missed items first (kept visible until resolved), then chronological.
        const ao = followUpBucket(a, now) === "overdue" ? 0 : 1;
        const bo = followUpBucket(b, now) === "overdue" ? 0 : 1;
        return ao - bo || followUpDueAt(a).localeCompare(followUpDueAt(b));
      });
  }, [all, tab, q, person, priority, date, now]);

  const grouped = useMemo(() => {
    const g: { key: string; items: FollowUp[] }[] = [];
    for (const f of list) {
      const k = followUpBucket(f, now) === "overdue" ? "overdue" : dayKey(followUpDueAt(f));
      const last = g.at(-1);
      if (last && last.key === k) last.items.push(f);
      else g.push({ key: k, items: [f] });
    }
    return g;
  }, [list, now]);

  const filtersActive = Boolean(q || person || priority || date);

  return (
    <PageContainer className="max-w-[1200px]">
      <PageHeader
        title="Follow-Ups"
        description="Exact date- and time-based check-ins. Missed follow-ups stay visible until resolved."
        actions={
          hasPermission(me, "followup.create") && (
            <Button variant="primary" onClick={() => openFollowUpForm()}>
              <Plus /> Add follow-up
            </Button>
          )
        }
      />
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <Segmented
          value={tab}
          onChange={setTab}
          ariaLabel="Follow-up view"
          options={[
            { value: "today", label: "Today", count: counts.today + counts.overdue },
            { value: "upcoming", label: "Upcoming", count: counts.upcoming },
            { value: "overdue", label: "Overdue", count: counts.overdue },
            { value: "completed", label: "Completed", count: counts.completed },
            { value: "all", label: "All", count: counts.all },
          ]}
        />
        <Segmented
          size="sm"
          value={mode}
          onChange={setMode}
          ariaLabel="Display"
          options={[
            { value: "timeline", label: "Timeline", icon: <ListOrdered /> },
            { value: "calendar", label: "Calendar", icon: <CalendarDays /> },
          ]}
        />
      </div>

      {mode === "calendar" ? (
        <CalendarView />
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-3" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search follow-ups…"
                className="h-9 w-full rounded-[10px] border border-line bg-surface pl-9 pr-3 text-[13px] focus:border-brand focus:outline-none"
                aria-label="Search follow-ups"
              />
            </div>
            {hasPermission(me, "followup.forOthers") && (
              <div className="w-[160px]">
                <Select
                  value={person}
                  onChange={(e) => setPerson(e.target.value)}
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
            )}
            <div className="w-[140px]">
              <Select
                value={priority}
                onChange={(e) => setPriority(e.target.value as Priority | "")}
                className="h-9 text-[13px]"
                aria-label="Priority"
              >
                <option value="">Any priority</option>
                {(Object.keys(PRIORITY) as Priority[]).map((p) => (
                  <option key={p} value={p}>
                    {PRIORITY[p].label}
                  </option>
                ))}
              </Select>
            </div>
            <div className="w-[190px]">
              <DatePicker value={date} onChange={setDate} placeholder="Any date" />
            </div>
            {filtersActive && (
              <button
                onClick={() => {
                  setQ("");
                  setPerson("");
                  setPriority("");
                  setDate(undefined);
                }}
                className="inline-flex h-9 items-center gap-1 px-2 text-[13px] font-medium text-brand hover:underline"
              >
                <X className="size-3.5" /> Clear
              </button>
            )}
          </div>

          {grouped.length === 0 ? (
            <Card>
              <EmptyState
                icon={Timer}
                title={tab === "overdue" ? "No missed follow-ups" : "No follow-ups here"}
                description={
                  tab === "today" ? "Nothing scheduled for today. Add one to stay on top of work." : undefined
                }
                action={
                  hasPermission(me, "followup.create") && (
                    <Button size="sm" variant="soft" onClick={() => openFollowUpForm()}>
                      <Plus /> Add follow-up
                    </Button>
                  )
                }
              />
            </Card>
          ) : (
            <div className="flex flex-col gap-6">
              {grouped.map((g) => (
                <section key={g.key}>
                  <h2 className="mb-2.5 flex items-baseline gap-2 px-1 text-[13px] font-medium">
                    {g.key === "overdue" ? (
                      <span className="text-brand">Missed — still open</span>
                    ) : (
                      <>
                        <span>{relativeDay(g.items[0]!.snoozedUntil ?? g.items[0]!.scheduledAt, now)}</span>
                        <span className="font-normal text-fg-3">
                          {fmtWeekday(followUpDueAt(g.items[0]!), "long")}, {fmtDate(followUpDueAt(g.items[0]!))}
                        </span>
                      </>
                    )}
                    <span className="rounded-full bg-hover px-2 text-xs font-normal leading-5 text-fg-3">
                      {g.items.length}
                    </span>
                  </h2>
                  <ol className="relative flex flex-col gap-2.5 before:absolute before:bottom-4 before:left-[5px] before:top-4 before:w-px before:bg-line">
                    {g.items.map((f) => (
                      <li key={f.id} className="relative pl-6">
                        <span
                          className={`absolute left-0 top-5 z-10 size-[11px] rounded-full border-2 border-surface ${
                            f.status === "done"
                              ? "bg-success"
                              : followUpBucket(f, now) === "overdue"
                                ? "bg-brand"
                                : "bg-line-strong"
                          }`}
                        />
                        <FollowUpCard f={f} now={now} showDate={tab !== "today"} />
                      </li>
                    ))}
                  </ol>
                </section>
              ))}
            </div>
          )}
        </>
      )}
    </PageContainer>
  );
}
