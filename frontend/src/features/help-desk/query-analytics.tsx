"use client";

import { useMemo } from "react";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card, CardHeader } from "@/components/ui/display";
import { isQueryOpen, isQueryUnanswered } from "@shared/domain";
import { formatMinutes } from "@/lib/utils";
import { MessageSquareLock } from "@/components/ui/icons";
import type { Query } from "@shared/types";

/** Super Admin only — aggregate help-desk metrics without exposing content. */
export function QueryAnalytics({ queries, now }: { queries: Query[]; now: Date }) {
  const stats = useMemo(() => {
    const open = queries.filter(isQueryOpen);
    const responded = queries.filter((q) => q.firstResponseAt);
    const resolved = queries.filter((q) => q.resolvedAt);
    const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
    const byCat: Record<string, number> = {};
    for (const q of queries) byCat[q.category] = (byCat[q.category] ?? 0) + 1;
    return {
      total: queries.length,
      unanswered: queries.filter(isQueryUnanswered).length,
      open: open.length,
      assigned: queries.filter((q) => q.status === "assigned").length,
      resolved: resolved.length,
      overdue: open.filter((q) => q.resolutionDeadline && new Date(q.resolutionDeadline) < now).length,
      firstResponse: avg(
        responded.map((q) => (new Date(q.firstResponseAt!).getTime() - new Date(q.createdAt).getTime()) / 60000),
      ),
      resolution: avg(
        resolved.map((q) => (new Date(q.resolvedAt!).getTime() - new Date(q.createdAt).getTime()) / 60000),
      ),
      categories: Object.entries(byCat)
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 6),
    };
  }, [queries, now]);

  const tiles = [
    ["Total queries", stats.total],
    ["Unanswered", stats.unanswered],
    ["Open", stats.open],
    ["Assigned", stats.assigned],
    ["Resolved", stats.resolved],
    ["Overdue deadlines", stats.overdue],
  ] as const;

  return (
    <Card>
      <CardHeader
        title="Help desk analytics"
        icon={MessageSquareLock}
        description="Super Admin only · counts and timings, no query content"
      />
      <div className="grid gap-4 p-4 sm:p-5 lg:grid-cols-[1fr_1fr]">
        <div className="grid grid-cols-3 gap-2">
          {tiles.map(([label, value]) => (
            <div key={label} className="rounded-[12px] bg-surface-2 p-3">
              <p
                className={`text-xl font-medium tabular-nums ${label === "Overdue deadlines" && value > 0 ? "text-brand" : ""}`}
              >
                {value}
              </p>
              <p className="text-[11px] text-fg-3">{label}</p>
            </div>
          ))}
          <div className="col-span-3 grid grid-cols-2 gap-2">
            <div className="rounded-[12px] bg-surface-2 p-3">
              <p className="text-xl font-medium tabular-nums">
                {stats.firstResponse ? formatMinutes(stats.firstResponse) : "—"}
              </p>
              <p className="text-[11px] text-fg-3">Avg. first response</p>
            </div>
            <div className="rounded-[12px] bg-surface-2 p-3">
              <p className="text-xl font-medium tabular-nums">
                {stats.resolution ? formatMinutes(stats.resolution) : "—"}
              </p>
              <p className="text-[11px] text-fg-3">Avg. resolution time</p>
            </div>
          </div>
        </div>
        <div className="min-h-[220px]">
          <p className="mb-2 text-xs font-medium text-fg-3">Common categories</p>
          <ResponsiveContainer width="100%" height={210}>
            <BarChart data={stats.categories} layout="vertical" margin={{ left: 8, right: 16 }}>
              <XAxis
                type="number"
                allowDecimals={false}
                tick={{ fontSize: 11, fill: "var(--fg-3)" }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                type="category"
                dataKey="name"
                width={150}
                tick={{ fontSize: 11, fill: "var(--fg-2)" }}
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
              <Bar dataKey="count" name="Queries" fill="var(--fg)" radius={[0, 6, 6, 0]} barSize={14} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </Card>
  );
}
