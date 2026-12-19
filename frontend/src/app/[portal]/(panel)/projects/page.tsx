"use client";

import { ArrowLeft, CalendarRange, FolderKanban, Pencil, Plus, Timer, Trash2 } from "@/components/ui/icons";
import { useSearchParams } from "next/navigation";
import { usePanelRouter } from "@/lib/panel-navigation";
import { useMemo } from "react";
import { toast } from "sonner";
import { PageContainer, PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { AvatarGroup, Card, EmptyState, ProgressRing } from "@/components/ui/display";
import { FollowUpCard } from "@/features/follow-ups/follow-up-card";
import { PriorityBadge } from "@/features/tasks/indicators";
import { TaskWorkspace } from "@/features/tasks/task-workspace";
import { useNow, useUsersMap, useVisibleFollowUps, useVisibleProjects, useVisibleTasks } from "@/hooks/use-data";
import { WORKSPACES } from "@shared/config/organization";
import { PASTEL_CLASS, PROJECT_STATUS } from "@shared/constants";
import { fmtDate, relativeDay } from "@shared/dates";
import { isTaskOverdue } from "@shared/domain";
import { cn } from "@/lib/utils";
import { canEditProject, hasPermission } from "@shared/permissions";
import { useAppStore, useCurrentUser } from "@/stores/app-store";
import { useUI } from "@/stores/ui-store";
import type { Project, Task } from "@shared/types";

function projectStats(p: Project, tasks: Task[], now: Date) {
  const list = tasks.filter((t) => t.projectId === p.id && t.status !== "cancelled");
  const done = list.filter((t) => t.status === "completed").length;
  return {
    total: list.length,
    done,
    overdue: list.filter((t) => isTaskOverdue(t, now)).length,
    progress: p.status === "completed" ? 100 : list.length ? Math.round((done / list.length) * 100) : 0,
  };
}

export default function ProjectsPage() {
  const params = useSearchParams();
  const id = params.get("id");
  return id ? <ProjectDetail id={id} /> : <ProjectList />;
}

function ProjectList() {
  const me = useCurrentUser();
  const now = useNow(60_000);
  const router = usePanelRouter();
  const users = useUsersMap();
  const projects = useVisibleProjects();
  const tasks = useVisibleTasks();
  const openProjectForm = useUI((s) => s.openProjectForm);
  const sorted = [...projects].sort(
    (a, b) =>
      Number(a.status === "completed") - Number(b.status === "completed") || a.deadline.localeCompare(b.deadline),
  );

  return (
    <PageContainer>
      <PageHeader
        title="Projects"
        description="Group related tasks with a simple board per project."
        actions={
          hasPermission(me, "project.create") && (
            <Button variant="primary" onClick={() => openProjectForm()}>
              <Plus /> Create project
            </Button>
          )
        }
      />
      {sorted.length === 0 ? (
        <Card>
          <EmptyState icon={FolderKanban} title="No projects yet" />
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {sorted.map((p) => {
            const s = projectStats(p, tasks, now);
            return (
              <button
                key={p.id}
                onClick={() => router.push(`/projects?id=${p.id}`)}
                className="group flex flex-col gap-4 rounded-[18px] border border-line bg-surface p-5 text-left shadow-card transition-[box-shadow,transform] hover:-translate-y-px hover:shadow-[0_10px_28px_-14px_rgba(24,24,27,0.25)]"
              >
                <div className="flex items-start gap-3">
                  <span
                    className={cn(
                      PASTEL_CLASS[p.color],
                      "flex size-10 shrink-0 items-center justify-center rounded-[12px] bg-[var(--pastel-bg)] text-[var(--pastel-fg)]",
                    )}
                  >
                    <FolderKanban className="size-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-medium">{p.name}</p>
                    <p className="text-xs text-fg-3">{WORKSPACES.find((w) => w.id === p.workspaceId)?.name}</p>
                  </div>
                  <ProgressRing
                    value={s.progress}
                    size={46}
                    color={p.status === "completed" ? "var(--success)" : "var(--fg)"}
                  />
                </div>
                {p.description && <p className="line-clamp-2 text-[13px] text-fg-2">{p.description}</p>}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={cn("rounded-full px-2 text-[11px] font-medium leading-5", PROJECT_STATUS[p.status].tone)}
                  >
                    {PROJECT_STATUS[p.status].label}
                  </span>
                  <PriorityBadge priority={p.priority} className="h-5 text-[11px]" />
                  {s.overdue > 0 && (
                    <span className="rounded-full bg-brand px-2 text-[11px] font-semibold leading-5 text-white">
                      {s.overdue} overdue
                    </span>
                  )}
                </div>
                <div className="mt-auto flex items-center justify-between border-t border-line pt-3 text-xs text-fg-2">
                  <AvatarGroup
                    users={[p.managerId, ...p.memberIds.filter((m) => m !== p.managerId)].map((m) => users[m])}
                    max={4}
                    size={24}
                  />
                  <span className="tabular-nums">
                    {s.done}/{s.total} tasks · due {relativeDay(p.deadline, now)}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </PageContainer>
  );
}

function ProjectDetail({ id }: { id: string }) {
  const me = useCurrentUser();
  const now = useNow(30_000);
  const router = usePanelRouter();
  const users = useUsersMap();
  const projects = useVisibleProjects();
  const project = projects.find((p) => p.id === id);
  const tasks = useVisibleTasks();
  const followUps = useVisibleFollowUps();
  const del = useAppStore((s) => s.deleteProject);
  const { openProjectForm, openTaskForm, askConfirm, openFollowUpForm } = useUI.getState();
  const projectTasks = useMemo(() => tasks.filter((t) => t.projectId === id), [tasks, id]);
  if (!project)
    return (
      <PageContainer>
        <Card>
          <EmptyState
            icon={FolderKanban}
            title="Project not found"
            description="It may have been removed, or you don't have access."
            action={<Button onClick={() => router.push("/projects")}>All projects</Button>}
          />
        </Card>
      </PageContainer>
    );
  const s = projectStats(project, tasks, now);
  const pfu = followUps.filter((f) => f.projectId === id && f.status === "pending");
  const canEdit = canEditProject(me, project);

  return (
    <PageContainer>
      <button
        onClick={() => router.push("/projects")}
        className="mb-3 flex items-center gap-1 text-[13px] font-medium text-fg-2 hover:text-fg"
      >
        <ArrowLeft className="size-4" /> Projects
      </button>
      <PageHeader
        title={project.name}
        description={project.description}
        actions={
          <>
            {canEdit && (
              <>
                <Button
                  variant="ghost"
                  onClick={() =>
                    askConfirm({
                      title: "Delete this project?",
                      description: "Its tasks are kept but unlinked from the project.",
                      tone: "danger",
                      confirmLabel: "Delete project",
                      onConfirm: () => {
                        del(project.id);
                        toast.success("Project deleted");
                        router.push("/projects");
                      },
                    })
                  }
                >
                  <Trash2 />
                </Button>
                <Button variant="secondary" onClick={() => openProjectForm(project.id)}>
                  <Pencil /> Edit
                </Button>
              </>
            )}
            {hasPermission(me, "task.create") && (
              <Button
                variant="primary"
                onClick={() => openTaskForm({ initial: { projectId: project.id, workspaceId: project.workspaceId } })}
              >
                <Plus /> Add task
              </Button>
            )}
          </>
        }
      />
      <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="flex items-center gap-4 p-4">
          <ProgressRing
            value={s.progress}
            size={52}
            color={project.status === "completed" ? "var(--success)" : "var(--fg)"}
          />
          <div>
            <p className="text-sm font-medium">
              {s.done} of {s.total} tasks done
            </p>
            <p className="text-xs text-fg-3">
              {s.overdue ? <span className="text-brand">{s.overdue} overdue</span> : "Nothing overdue"}
            </p>
          </div>
        </Card>
        <Card className="flex items-center gap-3 p-4">
          <CalendarRange className="size-5 text-fg-3" />
          <div>
            <p className="text-sm font-medium">
              {fmtDate(project.startDate, "short")} → {fmtDate(project.deadline)}
            </p>
            <p className="text-xs text-fg-3">
              {PROJECT_STATUS[project.status].label} · {project.priority} priority
            </p>
          </div>
        </Card>
        <Card className="flex items-center gap-3 p-4">
          <AvatarGroup
            users={[project.managerId, ...project.memberIds.filter((m) => m !== project.managerId)].map(
              (m) => users[m],
            )}
            max={5}
            size={28}
          />
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">Led by {users[project.managerId]?.name}</p>
            <p className="text-xs text-fg-3">{project.memberIds.length} team members</p>
          </div>
        </Card>
        <Card className="flex items-center justify-between gap-3 p-4">
          <div className="flex items-center gap-3">
            <Timer className="size-5 text-fg-3" />
            <p className="text-sm font-medium">{pfu.length} pending follow-ups</p>
          </div>
          {hasPermission(me, "followup.create") && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => openFollowUpForm({ initial: { projectId: project.id, workspaceId: project.workspaceId } })}
            >
              <Plus />
            </Button>
          )}
        </Card>
      </div>
      {pfu.length > 0 && (
        <div className="mb-5 grid gap-2 md:grid-cols-2">
          {pfu.map((f) => (
            <FollowUpCard key={f.id} f={f} now={now} compact showDate />
          ))}
        </div>
      )}
      <TaskWorkspace tasks={projectTasks} now={now} viewKey="local" emptyTitle="No tasks in this project yet" />
      {projectTasks.length === 0 && (
        <p className="mt-3 text-center text-[13px] text-fg-3">Add the first task to start the project board.</p>
      )}
    </PageContainer>
  );
}
