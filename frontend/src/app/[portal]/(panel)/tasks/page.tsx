"use client";

import { Lock, Plus } from "@/components/ui/icons";
import { useSearchParams } from "next/navigation";
import { useMemo } from "react";
import { PageContainer, PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/display";
import { TaskWorkspace, type TaskFilters } from "@/features/tasks/task-workspace";
import { useNow, useVisibleTasks } from "@/hooks/use-data";
import { isTaskOverdue, isTerminal } from "@shared/domain";
import { canAccessPage, isSuperAdmin } from "@shared/permissions";
import { useCurrentUser } from "@/stores/app-store";
import { useUI } from "@/stores/ui-store";

export default function TeamTasksPage() {
  const me = useCurrentUser();
  const now = useNow(30_000);
  const params = useSearchParams();
  const tasks = useVisibleTasks();
  const all = useVisibleTasks({ includeArchived: true });
  const archived = useMemo(() => all.filter((t) => t.archived), [all]);
  const openTaskForm = useUI((s) => s.openTaskForm);
  if (!canAccessPage(me, "tasks"))
    return (
      <PageContainer>
        <Card>
          <EmptyState
            icon={Lock}
            title="Team tasks are for managers"
            description="Use My Tasks to see the work assigned to you."
          />
        </Card>
      </PageContainer>
    );
  const open = tasks.filter((t) => !isTerminal(t.status));
  const initial: Partial<TaskFilters> = {};
  const status = params.get("status");
  if (status) initial.status = status as TaskFilters["status"];
  const assignee = params.get("assignee");
  if (assignee) initial.assignee = assignee;
  return (
    <PageContainer>
      <PageHeader
        title="Team Tasks"
        description={`${open.length} open · ${open.filter((t) => isTaskOverdue(t, now)).length} overdue · ${isSuperAdmin(me) ? "all departments" : "your departments"}`}
        actions={
          <Button variant="primary" onClick={() => openTaskForm()}>
            <Plus /> Create task
          </Button>
        }
      />
      <TaskWorkspace
        key={params.toString()}
        tasks={tasks}
        archived={archived}
        now={now}
        viewKey="teamTaskView"
        initialFilters={initial}
      />
    </PageContainer>
  );
}
