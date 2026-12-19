"use client";

import { AttachmentChips } from "@/components/shared/attachment-chips";

import {
  Archive,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Eye,
  Flame,
  Inbox,
  ListChecks,
  Lock,
  MailQuestion,
  MessageSquareDashed,
  MoreHorizontal,
  RotateCcw,
  Search,
  Share2,
  Timer,
  UserCheck,
  Users,
  Hourglass,
  type AppIcon,
} from "@/components/ui/icons";
import { useSearchParams } from "next/navigation";
import { usePanelRouter } from "@/lib/panel-navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DateTimeField } from "@/components/ui/date-time";
import { Avatar, Card, EmptyState, SegmentedProgress } from "@/components/ui/display";
import { Select } from "@/components/ui/form";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/overlay";
import { FollowUpCard } from "@/features/follow-ups/follow-up-card";
import { departmentName, PriorityBadge, StatusBadge } from "@/features/tasks/indicators";
import { useNow, useUsersMap, useVisibleQueries } from "@/hooks/use-data";
import { WORKSPACES } from "@shared/config/organization";
import { PRIORITY, QUERY_STATUS } from "@shared/constants";
import { fmtRelativeDateTime, timeAgo } from "@shared/dates";
import { isQueryOpen, isQueryUnanswered, taskProgress } from "@shared/domain";
import { cn } from "@/lib/utils";
import { useAppStore } from "@/stores/app-store";
import { useUI } from "@/stores/ui-store";
import type { Priority, Query, QueryStatus } from "@shared/types";
import { DelegationDialog } from "./delegation-dialog";
import { QueryComposer, QueryThread } from "./query-thread";

type Folder =
  "open" | "new" | "unanswered" | "urgent" | "in_progress" | "assigned" | "waiting_employee" | "resolved" | "archived";

const FOLDERS: { key: Folder; label: string; icon: AppIcon; test: (q: Query) => boolean }[] = [
  { key: "open", label: "All open", icon: Inbox, test: isQueryOpen },
  { key: "new", label: "New queries", icon: MailQuestion, test: (q) => q.status === "new" },
  { key: "unanswered", label: "Unanswered", icon: MessageSquareDashed, test: isQueryUnanswered },
  { key: "urgent", label: "Urgent", icon: Flame, test: (q) => isQueryOpen(q) && q.priority === "urgent" },
  {
    key: "in_progress",
    label: "In progress",
    icon: Hourglass,
    test: (q) => ["in_progress", "in_review", "reopened"].includes(q.status),
  },
  { key: "assigned", label: "Assigned", icon: Users, test: (q) => q.status === "assigned" },
  { key: "waiting_employee", label: "Waiting for employee", icon: Clock, test: (q) => q.status === "waiting_employee" },
  { key: "resolved", label: "Resolved", icon: CheckCircle2, test: (q) => q.status === "resolved" },
  { key: "archived", label: "Archived", icon: Archive, test: (q) => q.status === "archived" },
];

export function AdminInbox() {
  const categories = useAppStore((s) => s.orgSettings.helpDeskCategories);
  const params = useSearchParams();
  const router = usePanelRouter();
  const queries = useVisibleQueries();
  const users = useUsersMap();
  const now = useNow(30_000);
  const [folder, setFolder] = useState<Folder>((params.get("folder") as Folder) || "open");
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const selectedId = params.get("q");

  const list = useMemo(() => {
    const f = FOLDERS.find((x) => x.key === folder) ?? FOLDERS[0];
    const term = q.trim().toLowerCase();
    return queries
      .filter(f.test)
      .filter((x) => !category || x.category === category)
      .filter((x) => !term || `${x.title} ${x.code} ${users[x.employeeId]?.name ?? ""}`.toLowerCase().includes(term))
      .sort(
        (a, b) =>
          Number(b.unreadForAdmin) - Number(a.unreadForAdmin) ||
          PRIORITY[a.priority].rank - PRIORITY[b.priority].rank ||
          b.updatedAt.localeCompare(a.updatedAt),
      );
  }, [queries, folder, q, category, users]);

  const selected = useAppStore((s) => s.queries.find((x) => x.id === selectedId));
  const select = (id?: string) => router.replace(id ? `/help-desk?q=${id}` : "/help-desk", { scroll: false });

  return (
    <div className="flex h-[calc(100dvh-56px-64px)] min-h-[560px] lg:h-[calc(100dvh-64px)]">
      {/* Folders */}
      <aside
        className="hidden w-[220px] shrink-0 flex-col gap-0.5 border-r border-line p-3 xl:flex"
        aria-label="Help desk folders"
      >
        <p className="px-2 pb-2 pt-1 text-[11px] font-medium uppercase tracking-[0.06em] text-fg-3">
          Private help desk
        </p>
        {FOLDERS.map((f) => {
          const count = queries.filter(f.test).length;
          return (
            <button
              key={f.key}
              onClick={() => setFolder(f.key)}
              className={cn(
                "flex h-9 items-center gap-2.5 rounded-[10px] px-2.5 text-[13px] transition-colors",
                folder === f.key
                  ? "bg-surface font-medium text-fg shadow-card ring-1 ring-line"
                  : "text-fg-2 hover:bg-hover",
              )}
            >
              <f.icon className={cn("size-4", folder === f.key ? "text-brand" : "text-fg-3")} />
              <span className="flex-1 text-left">{f.label}</span>
              {count > 0 && <span className="text-xs tabular-nums text-fg-3">{count}</span>}
            </button>
          );
        })}
        <div className="mt-auto rounded-[12px] bg-surface-2 p-3 text-xs leading-relaxed text-fg-2">
          <Lock className="mb-1 size-4 text-fg" />
          Only you can see these queries. Managers and staff never get automatic access.
        </div>
      </aside>

      {/* List */}
      <section
        className={cn(
          "flex w-full flex-col border-r border-line md:w-[340px] md:shrink-0",
          selected && "hidden md:flex",
        )}
        aria-label="Queries"
      >
        <div className="flex flex-col gap-2 border-b border-line p-3">
          <div className="no-scrollbar -mx-1 flex gap-1 overflow-x-auto px-1 xl:hidden">
            {FOLDERS.map((f) => (
              <button
                key={f.key}
                onClick={() => setFolder(f.key)}
                className={cn(
                  "h-8 shrink-0 rounded-full border px-3 text-xs font-medium",
                  folder === f.key ? "border-ink bg-ink text-ink-fg" : "border-line text-fg-2",
                )}
              >
                {f.label} · {queries.filter(f.test).length}
              </button>
            ))}
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-3" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search queries or employees"
              className="h-9 w-full rounded-[10px] border border-line bg-surface pl-9 pr-3 text-[13px] focus:border-brand focus:outline-none"
              aria-label="Search queries"
            />
          </div>
          <Select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="h-9 text-[13px]"
            aria-label="Category"
          >
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
        </div>
        <ul className="scrollbar-thin flex-1 overflow-y-auto p-2">
          {list.length === 0 && <EmptyState compact icon={Inbox} title="No queries in this folder" />}
          {list.map((x) => (
            <li key={x.id}>
              <button
                onClick={() => select(x.id)}
                className={cn(
                  "flex w-full gap-3 rounded-[12px] p-3 text-left transition-colors",
                  x.id === selectedId ? "bg-surface shadow-card ring-1 ring-line" : "hover:bg-hover/70",
                )}
              >
                <Avatar user={users[x.employeeId]} size={36} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p
                      className={cn("flex-1 truncate text-[13px]", x.unreadForAdmin ? "font-semibold" : "font-medium")}
                    >
                      {users[x.employeeId]?.name}
                    </p>
                    <span className="shrink-0 text-[11px] text-fg-3">{timeAgo(x.updatedAt, now)}</span>
                  </div>
                  <p className="flex items-center gap-1.5 truncate text-[13px]">
                    {x.unreadForAdmin && <span className="size-2 shrink-0 rounded-full bg-brand" aria-label="Unread" />}
                    <span className="truncate">{x.title}</span>
                  </p>
                  <p className="mt-0.5 truncate text-xs text-fg-3">
                    {x.code}
                    {x.messages.length > 0 &&
                      ` · ${x.messages.at(-1)?.authorId === x.employeeId ? "" : "You · "}${x.messages.at(-1)?.body}`}
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <span
                      className={cn("rounded-full px-2 text-[11px] font-medium leading-5", QUERY_STATUS[x.status].tone)}
                    >
                      {QUERY_STATUS[x.status].label}
                    </span>
                    {x.priority !== "medium" && x.priority !== "low" && (
                      <PriorityBadge priority={x.priority} className="h-5 text-[11px]" />
                    )}
                    <span className="truncate text-[11px] text-fg-3">{x.category}</span>
                  </div>
                </div>
              </button>
            </li>
          ))}
        </ul>
      </section>

      {/* Detail */}
      <section className={cn("min-w-0 flex-1", !selected && "hidden md:block")} aria-label="Selected query">
        {selected ? (
          <QueryDetail key={selected.id} query={selected} onBack={() => select(undefined)} />
        ) : (
          <div className="flex h-full items-center justify-center p-6">
            <EmptyState
              icon={Lock}
              title="Select a query"
              description="Employee queries are private between the employee and you."
            />
          </div>
        )}
      </section>
    </div>
  );
}

function QueryDetail({ query, onBack }: { query: Query; onBack: () => void }) {
  const users = useUsersMap();
  const now = useNow(30_000);
  const store = useAppStore.getState;
  const ui = useUI.getState;
  const allNotes = useAppStore((s) => s.adminNotes);
  const notes = useMemo(() => allNotes.filter((n) => n.queryId === query.id), [allNotes, query.id]);
  const allTasks = useAppStore((s) => s.tasks);
  const resolutionTasks = useMemo(
    () => allTasks.filter((t) => query.resolutionTaskIds.includes(t.id)),
    [allTasks, query.resolutionTaskIds],
  );
  const allFollowUps = useAppStore((s) => s.followUps);
  const followUps = useMemo(() => allFollowUps.filter((f) => f.queryId === query.id), [allFollowUps, query.id]);
  const [delegateOpen, setDelegateOpen] = useState(false);
  const employee = users[query.employeeId];
  const activeGrants = query.accessGrants.filter((g) => !g.revokedAt);
  const ws = WORKSPACES.find((w) => w.id === query.workspaceId);
  const open = isQueryOpen(query);
  const deadlinePassed = query.resolutionDeadline && open && new Date(query.resolutionDeadline) < now;

  const resolve = () =>
    ui().askConfirm({
      title: "Mark this query as resolved?",
      description: `${employee?.name} will be asked to confirm the resolution. Delegated work does not close a query automatically.`,
      confirmLabel: "Mark resolved",
      onConfirm: () => {
        store().resolveQuery(query.id);
        toast.success("Marked as resolved", { description: "Waiting for the employee to confirm." });
      },
    });

  return (
    <div className="flex h-full flex-col">
      <header className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3 sm:px-5">
        <button
          onClick={onBack}
          className="rounded-lg p-1.5 text-fg-2 hover:bg-hover md:hidden"
          aria-label="Back to list"
        >
          <ArrowLeft className="size-5" />
        </button>
        <div className="min-w-0 flex-1 basis-[calc(100%-48px)] sm:basis-0">
          <p className="truncate text-xs text-fg-3">
            {query.code} · {query.category} · submitted {fmtRelativeDateTime(query.createdAt, now)}
          </p>
          <h2 className="text-[17px] font-medium leading-snug sm:truncate">{query.title}</h2>
        </div>
        <div className="ml-auto flex items-center gap-1.5">
          <Button size="sm" variant="secondary" onClick={() => setDelegateOpen(true)} disabled={!open}>
            <Share2 /> Delegate
          </Button>
          {open ? (
            <Button size="sm" variant="dark" onClick={resolve}>
              <CheckCircle2 /> Resolve
            </Button>
          ) : (
            <Button size="sm" variant="secondary" onClick={() => store().reopenQuery(query.id, "Reopened by admin")}>
              <RotateCcw /> Reopen
            </Button>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                className="flex size-8 items-center justify-center rounded-lg text-fg-2 hover:bg-hover"
                aria-label="More actions"
              >
                <MoreHorizontal className="size-[18px]" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-60">
              <DropdownMenuItem
                onSelect={() =>
                  ui().openFollowUpForm({
                    initial: {
                      queryId: query.id,
                      title: `Follow up on ${query.code}`,
                      priority: query.priority,
                      workspaceId: query.workspaceId,
                    },
                  })
                }
              >
                <Timer /> Schedule follow-up
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() =>
                  ui().openTaskForm({
                    resolutionForQueryId: query.id,
                    title: "Convert query to task",
                    initial: {
                      title: query.title,
                      description: query.description,
                      assigneeIds: [query.employeeId],
                      priority: query.priority,
                      workspaceId: query.workspaceId,
                    },
                  })
                }
              >
                <ListChecks /> Convert to task
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => store().setQueryStatus(query.id, "waiting_employee")}>
                <Clock /> Mark waiting for employee
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onSelect={() => {
                  store().archiveQuery(query.id);
                  toast.success("Query archived");
                }}
              >
                <Archive /> Archive
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      <div className="scrollbar-thin flex-1 overflow-y-auto">
        <div className="grid gap-5 p-4 sm:p-5 2xl:grid-cols-[1fr_320px]">
          <div className="flex min-w-0 flex-col gap-4 2xl:order-1">
            <QueryThread query={query} notes={notes} viewerIsAdmin />
            <QueryComposer query={query} isAdmin />
          </div>

          <aside className="flex flex-col gap-3 2xl:order-2">
            <Card className="p-4">
              <div className="flex items-center gap-3">
                <Avatar user={employee} size={40} />
                <div className="min-w-0">
                  <p className="font-medium">{employee?.name}</p>
                  <p className="truncate text-xs text-fg-3">
                    {employee?.title} · {employee && departmentName(employee.departmentId)} · {ws?.name}
                  </p>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <label className="text-xs text-fg-3">
                  Status
                  <Select
                    value={query.status}
                    onChange={(e) => store().setQueryStatus(query.id, e.target.value as QueryStatus)}
                    className="mt-1 h-9 text-[13px]"
                  >
                    {(Object.keys(QUERY_STATUS) as QueryStatus[]).map((s) => (
                      <option key={s} value={s}>
                        {QUERY_STATUS[s].label}
                      </option>
                    ))}
                  </Select>
                </label>
                <label className="text-xs text-fg-3">
                  Priority
                  <Select
                    value={query.priority}
                    onChange={(e) => store().setQueryPriority(query.id, e.target.value as Priority)}
                    className="mt-1 h-9 text-[13px]"
                  >
                    {(Object.keys(PRIORITY) as Priority[]).map((p) => (
                      <option key={p} value={p}>
                        {PRIORITY[p].label}
                      </option>
                    ))}
                  </Select>
                </label>
              </div>
              <div className="mt-3">
                <p className={cn("mb-1 text-xs", deadlinePassed ? "font-medium text-brand" : "text-fg-3")}>
                  Resolution deadline{deadlinePassed && " · passed"}
                </p>
                <DateTimeField
                  value={query.resolutionDeadline}
                  onChange={(iso) => store().setResolutionDeadline(query.id, iso)}
                />
              </div>
              {query.employeeConfirmedAt && (
                <p className="mt-3 rounded-lg bg-success-soft px-3 py-2 text-xs text-success">
                  Employee confirmed resolution {timeAgo(query.employeeConfirmedAt, now)}
                </p>
              )}
              {query.status === "resolved" && !query.employeeConfirmedAt && (
                <p className="mt-3 rounded-lg bg-warning-soft px-3 py-2 text-xs text-warning">
                  Waiting for the employee to confirm the resolution
                </p>
              )}
            </Card>

            {(resolutionTasks.length > 0 || activeGrants.length > 0) && (
              <Card className="p-4">
                <p className="mb-2 flex items-center gap-1.5 text-[13px] font-medium">
                  <UserCheck className="size-4 text-fg-2" /> Assignments
                </p>
                <div className="flex flex-col gap-2">
                  {resolutionTasks.map((t) => (
                    <button
                      key={t.id}
                      onClick={() => ui().openTask(t.id)}
                      className="flex flex-col gap-2 rounded-[12px] border border-line p-3 text-left hover:bg-hover/60"
                    >
                      <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-fg-3">
                        <Lock className="size-3" /> Confidential task · {users[t.assigneeIds[0]!]?.name}
                      </span>
                      <span className="text-[13px] font-medium">{t.title}</span>
                      <span className="flex items-center gap-2">
                        <StatusBadge status={t.status} />
                      </span>
                      <SegmentedProgress
                        value={taskProgress(t)}
                        segments={8}
                        tone={t.status === "completed" ? "success" : "ink"}
                      />
                      {t.status === "completed" && open && (
                        <span className="text-xs font-medium text-success">
                          Done — review and reply to {employee?.name}, then resolve.
                        </span>
                      )}
                    </button>
                  ))}
                  {activeGrants.map((g) => (
                    <div key={g.id} className="rounded-[12px] border border-line p-3">
                      <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-fg-3">
                        <Eye className="size-3" /> Shared with {users[g.grantedTo]?.name}
                      </p>
                      <p className="mt-1 text-xs text-fg-2">
                        Sees:{" "}
                        {[
                          g.share.title && "title",
                          g.share.category && "category",
                          g.share.description && "description",
                          g.share.employeeIdentity && "employee identity",
                          g.share.attachmentIds.length && `${g.share.attachmentIds.length} attachment(s)`,
                          g.share.messageIds.length && `${g.share.messageIds.length} message(s)`,
                        ]
                          .filter(Boolean)
                          .join(", ") || "instructions only"}
                      </p>
                      <p className="mt-1 text-xs italic text-fg-2">“{g.instructions}”</p>
                      {g.delegateReplies.map((r) => (
                        <p key={r.id} className="mt-2 rounded-lg bg-info-soft px-2.5 py-1.5 text-xs text-info">
                          {users[r.authorId]?.name}: {r.body} <span className="opacity-70">· {timeAgo(r.at, now)}</span>
                        </p>
                      ))}
                      <button
                        onClick={() => {
                          store().revokeGrant(query.id, g.id);
                          toast.success("Access revoked");
                        }}
                        className="mt-2 text-xs font-medium text-error hover:underline"
                      >
                        Revoke access
                      </button>
                    </div>
                  ))}
                </div>
              </Card>
            )}

            <Card className="p-4">
              <div className="mb-2 flex items-center justify-between">
                <p className="flex items-center gap-1.5 text-[13px] font-medium">
                  <Timer className="size-4 text-fg-2" /> Follow-ups
                </p>
                <button
                  onClick={() =>
                    ui().openFollowUpForm({
                      initial: {
                        queryId: query.id,
                        title: `Follow up on ${query.code}`,
                        priority: query.priority,
                        workspaceId: query.workspaceId,
                      },
                    })
                  }
                  className="text-xs font-medium text-brand hover:underline"
                >
                  Schedule
                </button>
              </div>
              {followUps.length === 0 ? (
                <p className="text-xs text-fg-3">No follow-ups yet.</p>
              ) : (
                <div className="flex flex-col gap-2">
                  {followUps.map((f) => (
                    <FollowUpCard key={f.id} f={f} now={now} compact showDate />
                  ))}
                </div>
              )}
            </Card>

            {query.attachments.length > 0 && (
              <Card className="p-4">
                <p className="text-[13px] font-medium">Attachments</p>
                <AttachmentChips items={query.attachments} />
              </Card>
            )}

            <Card className="p-4">
              <p className="mb-2 text-[13px] font-medium">History</p>
              <ol className="relative flex flex-col gap-2 border-l border-line pl-3.5">
                {query.history.slice(0, 10).map((h) => (
                  <li key={h.id} className="relative text-xs">
                    <span className="absolute -left-[19px] top-1 size-2 rounded-full bg-line-strong" />
                    <span className="text-fg">{h.action}</span>
                    <span className="block text-[11px] text-fg-3">
                      {users[h.by]?.name} · {fmtRelativeDateTime(h.at, now)}
                    </span>
                  </li>
                ))}
              </ol>
            </Card>
          </aside>
        </div>
      </div>
      <DelegationDialog query={query} open={delegateOpen} onOpenChange={setDelegateOpen} />
    </div>
  );
}
