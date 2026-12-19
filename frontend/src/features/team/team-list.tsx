"use client";

import { PageContainer, PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/controls";
import { Avatar, Card, EmptyState } from "@/components/ui/display";
import { Select } from "@/components/ui/form";
import {
  LayoutGrid,
  List,
  ListPlus,
  Lock,
  Mail,
  MoreHorizontal,
  Pencil,
  Search,
  Timer,
  UserMinus,
  UserPlus,
  Users,
} from "@/components/ui/icons";
import {
  Dialog,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/overlay";
import { createInvite, InviteDialog, type Invite } from "@/features/session/invite";
import { departmentName } from "@/features/tasks/indicators";
import { useNow, useScopedUsers, useVisibleTasks } from "@/hooks/use-data";
import { byAssignee } from "@/lib/indexes";
import { cn } from "@/lib/utils";
import { useAppStore, useCurrentUser } from "@/stores/app-store";
import { useUI } from "@/stores/ui-store";
import { DEPARTMENTS, WORKSPACES } from "@shared/config/organization";
import { ROLES } from "@shared/constants";
import { canAccessPage, canViewUserProfile, hasPermission, isSuperAdmin } from "@shared/permissions";
import type { RegistrationRequest, User } from "@shared/types";
import { usePanelRouter } from "@/lib/panel-navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { EmployeeForm } from "./employee-form";
import { RegistrationRequests, RegistrationLink } from "./registration-requests";
import { workload } from "./workload";
export function TeamList() {
  const me = useCurrentUser();
  const now = useNow(60_000);
  const router = usePanelRouter();
  const tasks = useVisibleTasks();
  const scopedUsers = useScopedUsers();
  const people = useMemo(() => scopedUsers.filter((u) => canViewUserProfile(me, u)), [scopedUsers, me]);
  const workloads = useMemo(() => {
    const byPerson = byAssignee(tasks);
    return new Map(people.map((u) => [u.id, workload(byPerson.get(u.id) ?? [], now)]));
  }, [tasks, people, now]);
  const [invite, setInvite] = useState<Invite>();
  const sendInvite = async (id: string, email: string) => setInvite(await createInvite(id, email));
  const [layout, setLayout] = useState<"grid" | "list">("grid");
  const [q, setQ] = useState("");
  const [dept, setDept] = useState("");
  const [editing, setEditing] = useState<{ user?: User; request?: RegistrationRequest } | null>(null);
  if (!canAccessPage(me, "team"))
    return (
      <PageContainer>
        <Card>
          <EmptyState
            icon={Lock}
            title="Team directory is for managers"
            action={<Button onClick={() => router.push(`/team?member=${me.id}`)}>View my profile</Button>}
          />
        </Card>
      </PageContainer>
    );
  const list = people
    .filter((u) => !dept || u.departmentId === dept)
    .filter((u) => `${u.name} ${u.title} ${u.email}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => Number(a.status === "inactive") - Number(b.status === "inactive") || a.name.localeCompare(b.name));

  return (
    <PageContainer>
      <PageHeader
        title="Team Members"
        description={
          isSuperAdmin(me)
            ? "Share the registration form or add an employee directly."
            : `${people.filter((u) => u.status === "active").length} active members`
        }
        actions={
          hasPermission(me, "team.manage") && (
            <>
              <RegistrationLink />
              <Button variant="primary" onClick={() => setEditing({})}>
                <UserPlus /> Add employee
              </Button>
            </>
          )
        }
      />
      {isSuperAdmin(me) && <RegistrationRequests review={(request) => setEditing({ request })} />}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-3" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search people"
            className="h-9 w-full rounded-[10px] border border-line bg-surface pl-9 pr-3 text-[13px] focus:border-brand focus:outline-none"
            aria-label="Search people"
          />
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
        <div className="flex-1" />
        <Segmented
          size="sm"
          value={layout}
          onChange={setLayout}
          options={[
            { value: "grid", label: "Grid", icon: <LayoutGrid /> },
            { value: "list", label: "List", icon: <List /> },
          ]}
        />
      </div>
      {layout === "grid" ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {list.map((u) => {
            const w = workloads.get(u.id)!;
            return (
              <Card key={u.id} className={cn("flex flex-col gap-4 p-4", u.status === "inactive" && "opacity-60")}>
                <div className="flex items-start gap-3">
                  <button
                    onClick={() => router.push(`/team?member=${u.id}`)}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    <Avatar user={u} size={44} />
                    <div className="min-w-0">
                      <p className="truncate font-medium hover:underline">{u.name}</p>
                      <p className="truncate text-xs text-fg-3">{u.title}</p>
                    </div>
                  </button>
                  <MemberMenu
                    invite={() => void sendInvite(u.id, u.email)}
                    u={u}
                    onEdit={() => setEditing({ user: u })}
                  />
                </div>
                <div className="flex flex-wrap gap-1.5 text-[11px]">
                  <span className="rounded-full bg-hover px-2 leading-5 text-fg-2">
                    {ROLES.find((r) => r.key === u.role)?.label}
                  </span>
                  <span className="rounded-full bg-hover px-2 leading-5 text-fg-2">
                    {departmentName(u.departmentId)}
                  </span>
                  {!!u.access?.length && isSuperAdmin(me) && (
                    <span className="rounded-full bg-info-soft px-2 leading-5 text-info">
                      {u.access.length} extra permissions
                    </span>
                  )}
                  <AccountStatus user={u} admin={isSuperAdmin(me)} />
                </div>
                <div className="grid grid-cols-4 gap-1 rounded-[12px] bg-surface-2 p-2 text-center">
                  {[
                    ["Assigned", w.assigned],
                    ["Pending", w.pending],
                    ["Done", w.completed],
                    ["Overdue", w.overdue],
                  ].map(([l, v]) => (
                    <div key={l as string}>
                      <p
                        className={cn(
                          "text-[15px] font-medium tabular-nums",
                          l === "Overdue" && (v as number) > 0 && "text-brand",
                        )}
                      >
                        {v}
                      </p>
                      <p className="text-[10px] text-fg-3">{l}</p>
                    </div>
                  ))}
                </div>
                <p className="text-xs text-fg-3">
                  Workload:{" "}
                  <span className={cn("font-medium", w.level === "High" ? "text-warning" : "text-fg")}>{w.level}</span>
                  {u.reportedActivity && <span> · {u.reportedActivity}</span>}
                </p>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card className="scrollbar-thin overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-[13px]">
            <thead className="text-xs text-fg-3">
              <tr>
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-3 font-medium">Role</th>
                <th className="px-3 font-medium">Department</th>
                <th className="px-3 font-medium">Workspace</th>
                <th className="px-3 text-center font-medium">Pending</th>
                <th className="px-3 text-center font-medium">Overdue</th>
                <th className="px-3 font-medium">Workload</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {list.map((u) => {
                const w = workloads.get(u.id)!;
                return (
                  <tr key={u.id} className={cn("border-t border-line", u.status === "inactive" && "opacity-60")}>
                    <td className="px-4 py-2.5">
                      <button
                        onClick={() => router.push(`/team?member=${u.id}`)}
                        className="flex items-center gap-2.5 text-left"
                      >
                        <Avatar user={u} size={30} />
                        <span>
                          <span className="block font-medium hover:underline">{u.name}</span>
                          <span className="block text-xs text-fg-3">{u.email}</span>
                          <AccountStatus user={u} admin={isSuperAdmin(me)} />
                        </span>
                      </button>
                    </td>
                    <td className="px-3">{ROLES.find((r) => r.key === u.role)?.label}</td>
                    <td className="px-3">{departmentName(u.departmentId)}</td>
                    <td className="px-3 text-xs text-fg-2">
                      {u.workspaceIds.map((w) => WORKSPACES.find((x) => x.id === w)?.shortName).join(", ")}
                    </td>
                    <td className="px-3 text-center tabular-nums">{w.pending}</td>
                    <td className={cn("px-3 text-center tabular-nums", w.overdue && "font-semibold text-brand")}>
                      {w.overdue}
                    </td>
                    <td className="px-3">{w.level}</td>
                    <td className="px-3">
                      <MemberMenu
                        invite={() => void sendInvite(u.id, u.email)}
                        u={u}
                        onEdit={() => setEditing({ user: u })}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}
      <Dialog open={!!editing} onOpenChange={(open) => !open && setEditing(null)}>
        {editing && (
          <EmployeeForm
            key={editing.user?.id ?? editing.request?.id ?? "new"}
            user={editing.user}
            request={editing.request}
            onClose={() => setEditing(null)}
            sendInvite={sendInvite}
          />
        )}
      </Dialog>
      <InviteDialog invite={invite} close={() => setInvite(undefined)} />
    </PageContainer>
  );
}

function AccountStatus({ user, admin }: { user: User; admin: boolean }) {
  if (user.status === "inactive")
    return <span className="rounded-full bg-error-soft px-2 text-xs text-error">Inactive</span>;
  if (!admin || isSuperAdmin(user)) return null;
  return user.pendingActivation ? (
    <span className="rounded-full bg-warning-soft px-2 text-xs leading-5 text-warning">Registration pending</span>
  ) : (
    <span className="rounded-full bg-success-soft px-2 text-xs leading-5 text-success">Registered</span>
  );
}

function MemberMenu({ u, onEdit, invite }: { u: User; onEdit: () => void; invite: () => void }) {
  const me = useCurrentUser();
  const router = usePanelRouter();
  const setStatus = useAppStore((s) => s.setUserStatus);
  const { openTaskForm, openFollowUpForm, askConfirm } = useUI.getState();
  const manage = hasPermission(me, "team.manage");
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          className="rounded-lg p-1.5 text-fg-3 hover:bg-hover hover:text-fg"
          aria-label={`Actions for ${u.name}`}
        >
          <MoreHorizontal className="size-4" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-52">
        <DropdownMenuItem onSelect={() => router.push(`/team?member=${u.id}`)}>
          <Users /> View profile
        </DropdownMenuItem>
        {u.status === "active" && hasPermission(me, "task.assign") && (
          <DropdownMenuItem onSelect={() => openTaskForm({ initial: { assigneeIds: [u.id] } })}>
            <ListPlus /> Assign task
          </DropdownMenuItem>
        )}
        {hasPermission(me, "followup.forOthers") && (
          <DropdownMenuItem
            onSelect={() => openFollowUpForm({ initial: { relatedUserId: u.id, title: `Check in with ${u.name}` } })}
          >
            <Timer /> Create follow-up
          </DropdownMenuItem>
        )}
        {manage && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={onEdit}>
              <Pencil /> Edit &amp; access
            </DropdownMenuItem>
            {u.id !== me.id && u.status === "active" && u.pendingActivation && (
              <DropdownMenuItem onSelect={invite}>
                <Mail /> Create invite link
              </DropdownMenuItem>
            )}
            {u.id !== me.id && (
              <DropdownMenuItem
                destructive={u.status === "active"}
                onSelect={() =>
                  u.status === "active"
                    ? askConfirm({
                        title: `Deactivate ${u.name}?`,
                        description: "They will no longer be assignable. Existing tasks and history are kept.",
                        tone: "danger",
                        confirmLabel: "Deactivate",
                        onConfirm: () => {
                          setStatus(u.id, "inactive");
                          toast.success(`${u.name} deactivated`);
                        },
                      })
                    : (setStatus(u.id, "active"), toast.success(`${u.name} reactivated`))
                }
              >
                <UserMinus /> {u.status === "active" ? "Deactivate" : "Reactivate"}
              </DropdownMenuItem>
            )}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
