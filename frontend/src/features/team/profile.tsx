"use client";

import { PageContainer } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/controls";
import { Avatar, Card, EmptyState } from "@/components/ui/display";
import { Textarea } from "@/components/ui/form";
import { ArrowLeft, Lock, Mail, Pencil, Phone, Plus, Timer, Trash2, Users } from "@/components/ui/icons";
import { Dialog } from "@/components/ui/overlay";
import { FollowUpCard } from "@/features/follow-ups/follow-up-card";
import { createInvite, InviteDialog, type Invite } from "@/features/session/invite";
import { departmentName } from "@/features/tasks/indicators";
import { TaskList } from "@/features/tasks/task-list";
import { entryMinutes } from "@/features/tasks/time-tracker";
import { useNow, useVisibleFollowUps, useVisibleTasks } from "@/hooks/use-data";
import { cn, formatMinutes } from "@/lib/utils";
import { useAppStore, useCurrentUser } from "@/stores/app-store";
import { useUI } from "@/stores/ui-store";
import { WORKSPACES } from "@shared/config/organization";
import { ROLES } from "@shared/constants";
import { fmtDate, fmtRelativeDateTime, timeAgo } from "@shared/dates";
import { canAccessPage, canViewUserProfile, hasPermission, isSuperAdmin } from "@shared/permissions";
import { usePanelRouter } from "@/lib/panel-navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { EmployeeForm } from "./employee-form";
import { workload } from "./workload";
export function Profile({ id }: { id: string }) {
  const me = useCurrentUser();
  const now = useNow(60_000);
  const router = usePanelRouter();
  const users = useAppStore((s) => s.users);
  const u = users.find((x) => x.id === id);
  const tasks = useVisibleTasks();
  const followUps = useVisibleFollowUps();
  const entries = useAppStore((s) => s.timeEntries);
  const allNotes = useAppStore((s) => s.adminNotes);
  const addNote = useAppStore((s) => s.addAdminNote);
  const deleteNote = useAppStore((s) => s.deleteAdminNote);
  const [note, setNote] = useState("");
  const [editing, setEditing] = useState(false);
  const [invite, setInvite] = useState<Invite>();
  const { openTaskForm, openFollowUpForm } = useUI.getState();
  const myTasks = useMemo(() => tasks.filter((t) => u && t.assigneeIds.includes(u.id)), [tasks, u]);

  if (!u || !canViewUserProfile(me, u))
    return (
      <PageContainer>
        <Card>
          <EmptyState
            icon={Lock}
            title="Profile not available"
            description="You can view your own profile and the people you manage."
          />
        </Card>
      </PageContainer>
    );
  const w = workload(myTasks, now);
  const fu = followUps.filter((f) => f.relatedUserId === u.id || f.ownerId === u.id);
  const visibleTaskIds = new Set(myTasks.map((t) => t.id));
  const logs = entries
    .filter((e) => e.userId === u.id && visibleTaskIds.has(e.taskId))
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  const notes = isSuperAdmin(me) ? allNotes.filter((n) => n.subjectUserId === u.id) : [];
  const activity = myTasks
    .flatMap((t) => t.activity.filter((a) => a.actorId === u.id).map((a) => ({ ...a, task: t })))
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 30);
  const completed = myTasks.filter((t) => t.status === "completed" && t.completedAt);
  const onTime = completed.filter((t) => t.completedAt! <= t.dueAt).length;
  const estimated = myTasks.reduce((s, t) => s + (t.estimateMinutes ?? 0), 0);
  const tracked = logs.reduce((s, e) => s + entryMinutes(e, now), 0);

  return (
    <PageContainer className="max-w-[1100px]">
      {canAccessPage(me, "team") && (
        <button
          onClick={() => router.push("/team")}
          className="mb-3 flex items-center gap-1 text-[13px] font-medium text-fg-2 hover:text-fg"
        >
          <ArrowLeft className="size-4" /> Team
        </button>
      )}
      <Card className="mb-5 flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
        <Avatar user={u} size={64} />
        <div className="min-w-0 flex-1">
          <h1 className="text-[22px] font-medium">{u.name}</h1>
          <p className="text-sm text-fg-2">
            {u.title} · {departmentName(u.departmentId)} · {ROLES.find((r) => r.key === u.role)?.label}
          </p>
          <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-fg-3">
            <span className="inline-flex items-center gap-1">
              <Mail className="size-3.5" /> {u.email}
            </span>
            {u.phone && (
              <span className="inline-flex items-center gap-1">
                <Phone className="size-3.5" /> {u.phone}
              </span>
            )}
            <span>Joined {fmtDate(u.joinedAt)}</span>
            <span>{u.workspaceIds.map((x) => WORKSPACES.find((y) => y.id === x)?.name).join(" · ")}</span>
            <span className={u.status === "active" ? "text-success" : "text-error"}>
              {u.status === "active" ? "Active" : "Inactive"}
            </span>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {hasPermission(me, "followup.forOthers") && u.id !== me.id && (
            <Button
              variant="secondary"
              onClick={() => openFollowUpForm({ initial: { relatedUserId: u.id, title: `Check in with ${u.name}` } })}
            >
              <Timer /> Follow-up
            </Button>
          )}
          {hasPermission(me, "task.assign") && u.status === "active" && (
            <Button variant="primary" onClick={() => openTaskForm({ initial: { assigneeIds: [u.id] } })}>
              <Plus /> Assign task
            </Button>
          )}
          {hasPermission(me, "team.manage") && (
            <Button variant="ghost" onClick={() => setEditing(true)} aria-label="Edit employee">
              <Pencil />
            </Button>
          )}
        </div>
      </Card>

      <Tabs defaultValue="overview">
        <TabsList className="mb-4">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="tasks">Tasks · {myTasks.length}</TabsTrigger>
          <TabsTrigger value="followups">Follow-Ups · {fu.length}</TabsTrigger>
          <TabsTrigger value="time">Time logs</TabsTrigger>
          <TabsTrigger value="activity">Activity</TabsTrigger>
          <TabsTrigger value="performance">Performance</TabsTrigger>
          {isSuperAdmin(me) && (
            <TabsTrigger value="notes">
              <Lock className="mr-1 inline size-3.5" /> Private admin notes
            </TabsTrigger>
          )}
        </TabsList>
        <TabsContent value="overview">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {[
              ["Assigned", w.assigned],
              ["Pending", w.pending],
              ["Completed", w.completed],
              ["Overdue", w.overdue],
              ["Workload", w.level],
            ].map(([l, v]) => (
              <Card key={l as string} className="p-4">
                <p
                  className={cn(
                    "text-2xl font-medium tabular-nums",
                    l === "Overdue" && (v as number) > 0 && "text-brand",
                  )}
                >
                  {v}
                </p>
                <p className="text-xs text-fg-3">{l}</p>
              </Card>
            ))}
          </div>
          {u.reportedActivity && (
            <Card className="mt-3 p-4 text-sm">
              <span className="text-fg-3">Self-reported status: </span>
              {u.reportedActivity}
              {u.reportedActivityAt && <span className="text-fg-3"> · {timeAgo(u.reportedActivityAt, now)}</span>}
            </Card>
          )}
        </TabsContent>
        <TabsContent value="tasks">
          <TaskList tasks={myTasks} now={now} showAssignees={false} />
        </TabsContent>
        <TabsContent value="followups" className="flex flex-col gap-2">
          {fu.length === 0 ? (
            <Card>
              <EmptyState icon={Timer} title="No follow-ups" />
            </Card>
          ) : (
            fu.map((f) => <FollowUpCard key={f.id} f={f} now={now} showDate />)
          )}
        </TabsContent>
        <TabsContent value="time">
          <Card className="divide-y divide-line">
            {logs.length === 0 && <EmptyState icon={Timer} title="No time logged" />}
            {logs.map((e) => (
              <div key={e.id} className="flex items-center gap-3 px-4 py-3 text-[13px]">
                <span className="min-w-0 flex-1 truncate">{tasks.find((t) => t.id === e.taskId)?.title}</span>
                <span className="text-fg-3">{fmtRelativeDateTime(e.startedAt, now)}</span>
                <span className={cn("w-16 text-right tabular-nums", !e.endedAt && "font-medium text-brand")}>
                  {e.endedAt ? formatMinutes(entryMinutes(e, now)) : "running"}
                </span>
              </div>
            ))}
          </Card>
        </TabsContent>
        <TabsContent value="activity">
          <Card className="p-4">
            {activity.length === 0 ? (
              <EmptyState compact icon={Users} title="No recent activity" />
            ) : (
              <ol className="relative flex flex-col gap-3 border-l border-line pl-4">
                {activity.map((a) => (
                  <li key={a.id} className="relative text-[13px]">
                    <span className="absolute -left-[21px] top-1.5 size-2.5 rounded-full border-2 border-surface bg-line-strong" />
                    {a.action} <span className="font-medium">{a.task.title}</span>
                    <span className="block text-[11px] text-fg-3">{fmtRelativeDateTime(a.at, now)}</span>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </TabsContent>
        <TabsContent value="performance">
          <div className="grid gap-3 sm:grid-cols-3">
            <Card className="p-4">
              <p className="text-2xl font-medium">
                {completed.length ? `${Math.round((onTime / completed.length) * 100)}%` : "—"}
              </p>
              <p className="text-xs text-fg-3">
                On-time completion ({onTime}/{completed.length})
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-2xl font-medium">{formatMinutes(tracked)}</p>
              <p className="text-xs text-fg-3">Tracked time (self-reported timers)</p>
            </Card>
            <Card className="p-4">
              <p className="text-2xl font-medium">{estimated ? formatMinutes(estimated) : "—"}</p>
              <p className="text-xs text-fg-3">Estimated across assigned tasks</p>
            </Card>
          </div>
          <p className="mt-3 text-xs text-fg-3">
            Indicators are context for conversations, not rankings. No screenshots, keystrokes or hidden monitoring are
            collected.
          </p>
        </TabsContent>
        {isSuperAdmin(me) && (
          <TabsContent value="notes">
            <Card className="p-4">
              <p className="mb-3 flex items-center gap-1.5 text-xs text-fg-2">
                <Lock className="size-3.5" /> Visible only to the Super Admin. Never shown to {u.name}, managers, search
                or notifications.
              </p>
              <div className="flex flex-col gap-2">
                {notes.map((n) => (
                  <div
                    key={n.id}
                    className="flex items-start gap-2 rounded-[12px] border border-dashed border-ink/40 bg-surface-2 p-3 text-[13px]"
                  >
                    <p className="flex-1 whitespace-pre-wrap">{n.body}</p>
                    <span className="text-[11px] text-fg-3">{timeAgo(n.createdAt, now)}</span>
                    <button
                      onClick={() => deleteNote(n.id)}
                      className="text-fg-3 hover:text-error"
                      aria-label="Delete note"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                ))}
              </div>
              <div className="mt-3 flex flex-col gap-2">
                <Textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Add a private note…"
                />
                <Button
                  size="sm"
                  variant="dark"
                  className="self-end"
                  disabled={!note.trim()}
                  onClick={() => {
                    addNote({ subjectUserId: u.id, body: note });
                    setNote("");
                    toast.success("Private note saved");
                  }}
                >
                  <Lock /> Save private note
                </Button>
              </div>
            </Card>
          </TabsContent>
        )}
      </Tabs>
      <Dialog open={editing} onOpenChange={setEditing}>
        {editing && (
          <EmployeeForm
            user={u}
            onClose={() => setEditing(false)}
            sendInvite={async (id, email) => setInvite(await createInvite(id, email))}
          />
        )}
      </Dialog>
      <InviteDialog invite={invite} close={() => setInvite(undefined)} />
    </PageContainer>
  );
}
