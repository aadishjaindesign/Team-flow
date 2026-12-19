"use client";

import { AttachmentChips } from "@/components/shared/attachment-chips";

import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Lock,
  MessageSquareLock,
  Plus,
  RotateCcw,
  Send,
  Share2,
} from "@/components/ui/icons";
import { useSearchParams } from "next/navigation";
import { usePanelRouter } from "@/lib/panel-navigation";
import { useState } from "react";
import { toast } from "sonner";
import { PageContainer, PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/controls";
import { Avatar, Card, EmptyState } from "@/components/ui/display";
import { Textarea } from "@/components/ui/form";
import { useNow, useSharedQueries, useUsersMap, useVisibleQueries } from "@/hooks/use-data";
import { PRIVACY_MESSAGE, QUERY_STATUS } from "@shared/constants";
import { fmtDate, fmtRelativeDateTime, timeAgo } from "@shared/dates";
import { cn, truncate } from "@/lib/utils";
import type { SharedQueryView } from "@shared/permissions";
import { useAppStore, useCurrentUser, useSaveAction } from "@/stores/app-store";
import { useUI } from "@/stores/ui-store";
import type { Query } from "@shared/types";
import { PushPrompt } from "@/features/notifications/push-toggle";
import { QueryComposer, QueryThread } from "./query-thread";

const STEPS = ["Submitted", "In review", "In progress", "Resolved", "Confirmed"];
function stepFor(q: Query) {
  if (q.employeeConfirmedAt) return 4;
  if (q.status === "resolved" || q.status === "archived") return 3;
  if (["in_progress", "assigned", "waiting_employee", "reopened"].includes(q.status)) return 2;
  if (q.status === "in_review") return 1;
  return 0;
}

export function EmployeeHelpDesk() {
  const me = useCurrentUser();
  const params = useSearchParams();
  const router = usePanelRouter();
  const now = useNow(30_000);
  const queries = useVisibleQueries().filter((q) => q.employeeId === me.id);
  const shared = useSharedQueries();
  const openQueryForm = useUI((s) => s.openQueryForm);
  const [tab, setTab] = useState<"mine" | "shared">(params.get("shared") ? "shared" : "mine");
  const selectedId = params.get("q");
  const sharedId = params.get("shared");
  const selected = queries.find((q) => q.id === selectedId);
  const selectedShared = shared.find((s) => s.queryId === sharedId);

  if (selected)
    return <EmployeeQueryView key={selected.id} query={selected} onBack={() => router.replace("/help-desk")} />;
  if (selectedShared)
    return (
      <SharedQueryPanel
        key={selectedShared.grantId}
        view={selectedShared}
        onBack={() => router.replace("/help-desk?shared=list")}
      />
    );

  return (
    <PageContainer className="max-w-[960px]">
      <PageHeader
        title="Ask Admin"
        description="Private conversations between you and the Super Admin."
        actions={
          <Button variant="primary" onClick={() => openQueryForm()}>
            <Plus /> New private query
          </Button>
        }
      />
      <PushPrompt />
      <div className="mb-4 flex items-start gap-3 rounded-[14px] border border-success/25 bg-success-soft p-3.5 text-[13px] leading-relaxed">
        <Lock className="mt-0.5 size-4 shrink-0 text-success" />
        {PRIVACY_MESSAGE}
      </div>
      {shared.length > 0 && (
        <Segmented
          className="mb-4"
          value={tab}
          onChange={setTab}
          options={[
            { value: "mine", label: "My queries", count: queries.length },
            { value: "shared", label: "Shared with me", count: shared.length },
          ]}
        />
      )}

      {tab === "mine" ? (
        queries.length === 0 ? (
          <Card>
            <EmptyState
              icon={MessageSquareLock}
              title="No queries yet"
              description="Have a doubt, an issue or a confidential concern? Ask the Super Admin privately."
              action={
                <Button variant="soft" onClick={() => openQueryForm()}>
                  Ask Admin
                </Button>
              }
            />
          </Card>
        ) : (
          <Card className="divide-y divide-line overflow-hidden">
            {queries
              .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
              .map((q) => {
                const last = [...q.messages].reverse().find((m) => m.authorId !== me.id && m.kind !== "system");
                return (
                  <button
                    key={q.id}
                    onClick={() => router.push(`/help-desk?q=${q.id}`)}
                    className="flex w-full flex-col gap-1.5 p-4 text-left hover:bg-hover/60 sm:flex-row sm:items-center sm:gap-4"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-2 text-sm font-medium">
                        {q.unreadForEmployee && (
                          <span className="size-2 shrink-0 rounded-full bg-brand" aria-label="New reply" />
                        )}
                        <span className="truncate">{q.title}</span>
                      </p>
                      <p className="text-xs text-fg-3">
                        {q.code} · {q.category} · submitted {fmtDate(q.createdAt)}
                      </p>
                      {last && <p className="mt-1 truncate text-[13px] text-fg-2">Admin: {truncate(last.body, 110)}</p>}
                    </div>
                    <div className="flex items-center gap-3 sm:flex-col sm:items-end sm:gap-1">
                      <span
                        className={cn(
                          "rounded-full px-2 text-[11px] font-medium leading-5",
                          QUERY_STATUS[q.status].tone,
                        )}
                      >
                        {QUERY_STATUS[q.status].label}
                      </span>
                      <span className="text-[11px] text-fg-3">Updated {timeAgo(q.updatedAt, now)}</span>
                    </div>
                  </button>
                );
              })}
          </Card>
        )
      ) : (
        <Card className="divide-y divide-line overflow-hidden">
          {shared.map((s) => (
            <button
              key={s.grantId}
              onClick={() => router.push(`/help-desk?shared=${s.queryId}`)}
              className="flex w-full items-center gap-4 p-4 text-left hover:bg-hover/60"
            >
              <Share2 className="size-5 shrink-0 text-info" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{s.title ?? "Help desk item shared with you"}</p>
                <p className="truncate text-xs text-fg-3">
                  {s.code} · shared {timeAgo(s.grantedAt, now)} · {truncate(s.instructions, 80)}
                </p>
              </div>
              <span className={cn("rounded-full px-2 text-[11px] font-medium leading-5", QUERY_STATUS[s.status].tone)}>
                {QUERY_STATUS[s.status].label}
              </span>
            </button>
          ))}
        </Card>
      )}
    </PageContainer>
  );
}

function EmployeeQueryView({ query, onBack }: { query: Query; onBack: () => void }) {
  const store = useAppStore.getState;
  const [reopenReason, setReopenReason] = useState("");
  const [showReopen, setShowReopen] = useState(false);
  const step = stepFor(query);
  const resolvedPending = query.status === "resolved" && !query.employeeConfirmedAt;

  return (
    <PageContainer className="max-w-[860px]">
      <button onClick={onBack} className="mb-3 flex items-center gap-1 text-[13px] font-medium text-fg-2 hover:text-fg">
        <ArrowLeft className="size-4" /> My queries
      </button>
      <div className="mb-4">
        <p className="text-xs text-fg-3">
          {query.code} · {query.category} · submitted {fmtRelativeDateTime(query.createdAt)}
        </p>
        <h1 className="text-[22px] font-medium leading-tight tracking-[-0.01em]">{query.title}</h1>
      </div>

      {/* Progress */}
      <ol className="mb-5 flex items-center gap-1" aria-label="Resolution progress">
        {STEPS.map((s, i) => (
          <li key={s} className="flex flex-1 flex-col gap-1.5">
            <span className={cn("h-1.5 rounded-full", i <= step ? (i === 4 ? "bg-success" : "bg-ink") : "bg-hover")} />
            <span className={cn("text-[11px]", i <= step ? "font-medium text-fg" : "text-fg-3")}>{s}</span>
          </li>
        ))}
      </ol>

      {resolvedPending && (
        <Card className="mb-4 border-success/30 bg-success-soft p-4">
          <p className="flex items-center gap-2 text-sm font-medium text-success">
            <CheckCircle2 className="size-4" /> The admin marked this query as resolved
          </p>
          <p className="mt-1 text-[13px] text-fg-2">
            Is your issue fixed? Confirm to close it, or reopen it with a reason.
          </p>
          {showReopen ? (
            <div className="mt-3 flex flex-col gap-2">
              <Textarea
                rows={2}
                value={reopenReason}
                onChange={(e) => setReopenReason(e.target.value)}
                placeholder="Why is it not resolved yet?"
                autoFocus
              />
              <div className="flex gap-2">
                <Button size="sm" variant="ghost" onClick={() => setShowReopen(false)}>
                  Cancel
                </Button>
                <Button
                  size="sm"
                  variant="dark"
                  onClick={() => {
                    if (reopenReason.trim().length < 3) return toast.error("Add a short reason");
                    store().reopenQuery(query.id, reopenReason.trim());
                    setShowReopen(false);
                    toast.success("Query reopened");
                  }}
                >
                  Reopen query
                </Button>
              </div>
            </div>
          ) : (
            <div className="mt-3 flex gap-2">
              <Button
                size="sm"
                variant="dark"
                onClick={() => {
                  store().confirmQueryResolution(query.id);
                  toast.success("Thanks — resolution confirmed");
                }}
              >
                <Check /> Confirm resolution
              </Button>
              <Button size="sm" variant="secondary" onClick={() => setShowReopen(true)}>
                <RotateCcw /> Reopen
              </Button>
            </div>
          )}
        </Card>
      )}
      {query.employeeConfirmedAt && (
        <p className="mb-4 flex items-center justify-between gap-2 rounded-[12px] bg-success-soft px-4 py-3 text-[13px] text-success">
          <span>
            <CheckCircle2 className="mr-1.5 inline size-4" />
            Closed — you confirmed the resolution {fmtRelativeDateTime(query.employeeConfirmedAt)}.
          </span>
          <button onClick={() => setShowReopen(true)} className="font-medium underline">
            Reopen
          </button>
        </p>
      )}
      {query.employeeConfirmedAt && showReopen && (
        <div className="mb-4 flex flex-col gap-2">
          <Textarea
            rows={2}
            value={reopenReason}
            onChange={(e) => setReopenReason(e.target.value)}
            placeholder="Why do you need to reopen it?"
            autoFocus
          />
          <Button
            size="sm"
            variant="dark"
            className="self-end"
            onClick={() => {
              if (reopenReason.trim().length < 3) return toast.error("Add a short reason");
              store().reopenQuery(query.id, reopenReason.trim());
              setShowReopen(false);
            }}
          >
            Reopen query
          </Button>
        </div>
      )}

      <div className="flex flex-col gap-4">
        <QueryThread query={query} viewerIsAdmin={false} />
        {query.status !== "archived" && <QueryComposer query={query} isAdmin={false} />}
      </div>
    </PageContainer>
  );
}

/** Delegate's redacted view (Option A). */
function SharedQueryPanel({ view, onBack }: { view: SharedQueryView; onBack: () => void }) {
  const users = useUsersMap();
  const reply = useAppStore((s) => s.delegateReply);
  const { save, saving } = useSaveAction();
  const [text, setText] = useState("");
  return (
    <PageContainer className="max-w-[860px]">
      <button onClick={onBack} className="mb-3 flex items-center gap-1 text-[13px] font-medium text-fg-2 hover:text-fg">
        <ArrowLeft className="size-4" /> Shared with me
      </button>
      <div className="mb-4 flex items-start gap-3 rounded-[14px] border border-info/25 bg-info-soft p-3.5 text-[13px] text-fg">
        <Share2 className="mt-0.5 size-4 shrink-0 text-info" />
        The Super Admin shared only the details below so you can help resolve this. Your updates go to the Super Admin
        only.
      </div>
      <Card className="flex flex-col gap-3 p-5">
        <p className="text-xs text-fg-3">
          {view.code}
          {view.category && ` · ${view.category}`} · shared {fmtRelativeDateTime(view.grantedAt)}
        </p>
        <h1 className="text-[20px] font-medium">{view.title ?? "Help desk item (title not shared)"}</h1>
        {view.employeeId ? (
          <p className="flex items-center gap-2 text-[13px]">
            <Avatar user={users[view.employeeId]} size={22} /> Raised by {users[view.employeeId]?.name}
          </p>
        ) : (
          <p className="text-[13px] italic text-fg-3">The employee&apos;s identity was not shared.</p>
        )}
        {view.description && (
          <p className="whitespace-pre-wrap rounded-[12px] bg-surface-2 p-3 text-sm">{view.description}</p>
        )}
        <AttachmentChips items={view.attachments} />
        {view.messages.map((m) => (
          <p key={m.id} className="rounded-[12px] bg-hover p-3 text-[13px]">
            <span className="font-medium">{users[m.authorId]?.name}:</span> {m.body}
          </p>
        ))}
        <div className="rounded-[12px] border border-line p-3">
          <p className="text-xs font-medium text-fg-3">Instructions from the Super Admin</p>
          <p className="mt-1 text-sm">{view.instructions}</p>
          {view.resolutionDeadline && (
            <p className="mt-1 text-xs text-fg-2">Needed by {fmtRelativeDateTime(view.resolutionDeadline)}</p>
          )}
        </div>
      </Card>
      <div className="mt-4 flex flex-col gap-3">
        {view.delegateReplies.map((r) => (
          <div key={r.id} className="flex gap-2.5">
            <Avatar user={users[r.authorId]} size={28} />
            <div className="rounded-[14px] rounded-tl-[4px] border border-line bg-surface px-3.5 py-2">
              <p className="text-xs text-fg-3">
                {users[r.authorId]?.name} · {fmtRelativeDateTime(r.at)}
              </p>
              <p className="text-sm">{r.body}</p>
            </div>
          </div>
        ))}
        <div className="rounded-[16px] border border-line bg-surface p-2">
          <p className="mb-1 flex items-center gap-1.5 px-1.5 text-xs font-medium text-fg-2">
            <Lock className="size-3.5" /> Visible to: the Super Admin only
          </p>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={3}
            placeholder="Post an update for the Super Admin…"
            className="w-full resize-none bg-transparent px-1.5 py-1 text-sm outline-none placeholder:text-fg-3"
            disabled={saving}
            aria-label="Update for the Super Admin"
          />
          <div className="flex justify-end">
            <Button
              size="sm"
              variant="primary"
              disabled={saving || !text.trim()}
              onClick={async () => {
                if (!(await save(() => reply(view.queryId, view.grantId, text)))) return;
                setText("");
                toast.success("Update sent to the Super Admin");
              }}
            >
              <Send /> Send update
            </Button>
          </div>
        </div>
      </div>
    </PageContainer>
  );
}
