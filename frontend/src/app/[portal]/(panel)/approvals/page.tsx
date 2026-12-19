"use client";

import { CheckCircle2, ClipboardCheck, Inbox, Lock, RotateCcw } from "@/components/ui/icons";
import { useState } from "react";
import { PageContainer, PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/controls";
import { Avatar, Card, EmptyState } from "@/components/ui/display";
import { CategoryLabel, PriorityBadge, StatusBadge } from "@/features/tasks/indicators";
import { useNow, useUsersMap, useVisibleTasks } from "@/hooks/use-data";
import { fmtRelativeDateTime, timeAgo } from "@shared/dates";
import { truncate } from "@/lib/utils";
import { canAccessPage, canReviewTask } from "@shared/permissions";
import { useAppStore, useCurrentUser } from "@/stores/app-store";
import { useUI } from "@/stores/ui-store";

export default function ApprovalsPage() {
  const me = useCurrentUser();
  const now = useNow(60_000);
  const users = useUsersMap();
  const org = useAppStore((s) => s.orgSettings);
  const tasks = useVisibleTasks();
  const { setReviewTask, openTask } = useUI.getState();
  const [tab, setTab] = useState<"pending" | "revision" | "history">("pending");
  if (!canAccessPage(me, "approvals"))
    return (
      <PageContainer>
        <Card>
          <EmptyState icon={Lock} title="Approvals are for reviewers" />
        </Card>
      </PageContainer>
    );
  const reviewable = tasks.filter((t) => canReviewTask(me, t));
  const pending = reviewable.filter((t) => t.status === "submitted");
  const revision = reviewable.filter((t) => t.status === "revision");
  const history = reviewable
    .flatMap((t) => t.approvals.map((a) => ({ t, a })))
    .sort((x, y) => y.a.at.localeCompare(x.a.at));

  return (
    <PageContainer className="max-w-[1100px]">
      <PageHeader title="Approvals" description="Review submitted work, approve it or request a revision." />
      <Segmented
        className="mb-4"
        value={tab}
        onChange={setTab}
        options={[
          { value: "pending", label: "Waiting for review", count: pending.length },
          { value: "revision", label: "In revision", count: revision.length },
          { value: "history", label: "Decisions", count: history.length },
        ]}
      />
      {tab !== "history" ? (
        (tab === "pending" ? pending : revision).length === 0 ? (
          <Card>
            <EmptyState
              icon={Inbox}
              title={tab === "pending" ? "Nothing waiting for review" : "No tasks in revision"}
            />
          </Card>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {(tab === "pending" ? pending : revision).map((t) => {
              const sub = t.submissions.at(-1);
              const img = sub?.attachments.find((a) => a.dataUrl);
              return (
                <Card key={t.id} className="flex min-w-0 flex-col gap-3 p-4 [overflow-wrap:anywhere]">
                  <div className="flex flex-wrap items-center gap-2">
                    <CategoryLabel task={t} org={org} />
                    <PriorityBadge priority={t.priority} />
                    <div className="flex-1" />
                    <StatusBadge status={t.status} />
                  </div>
                  <button onClick={() => openTask(t.id)} className="text-left text-[15px] font-medium hover:underline">
                    {t.title}
                  </button>
                  {sub && (
                    <div className="flex gap-3 rounded-[12px] bg-surface-2 p-3">
                      {img && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={img.dataUrl} alt={img.name} className="h-16 w-24 shrink-0 rounded-lg object-cover" />
                      )}
                      <div className="min-w-0 text-[13px]">
                        <p className="flex items-center gap-1.5 text-xs text-fg-3">
                          <Avatar user={users[sub.submittedBy]} size={18} /> {users[sub.submittedBy]?.name} · v
                          {sub.version} · {timeAgo(sub.submittedAt, now)}
                        </p>
                        <p className="mt-1 text-fg-2">{truncate(sub.notes, 120)}</p>
                      </div>
                    </div>
                  )}
                  <p className="text-xs text-fg-3">Due {fmtRelativeDateTime(t.dueAt, now)}</p>
                  {tab === "pending" && (
                    <div className="flex gap-2">
                      <Button size="sm" variant="primary" onClick={() => setReviewTask(t.id)}>
                        <CheckCircle2 /> Review
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => openTask(t.id)}>
                        Open task
                      </Button>
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        )
      ) : history.length === 0 ? (
        <Card>
          <EmptyState icon={ClipboardCheck} title="No decisions yet" />
        </Card>
      ) : (
        <Card className="divide-y divide-line">
          {history.map(({ t, a }) => (
            <button
              key={a.id}
              onClick={() => openTask(t.id)}
              className="flex w-full items-center gap-3 p-4 text-left hover:bg-hover/60"
            >
              {a.decision === "approved" ? (
                <CheckCircle2 className="size-5 text-success" />
              ) : (
                <RotateCcw className="size-5 text-warning" />
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{t.title}</p>
                <p className="truncate text-xs text-fg-3">
                  {a.decision === "approved" ? "Approved" : "Revision requested"} by {users[a.reviewerId]?.name} ·{" "}
                  {fmtRelativeDateTime(a.at, now)}
                  {a.feedback && ` · “${truncate(a.feedback, 60)}”`}
                </p>
              </div>
            </button>
          ))}
        </Card>
      )}
    </PageContainer>
  );
}
