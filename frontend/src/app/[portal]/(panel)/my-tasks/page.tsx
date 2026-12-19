"use client";

import { Plus } from "@/components/ui/icons";
import { useMemo } from "react";
import { PageContainer, PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { TaskWorkspace } from "@/features/tasks/task-workspace";
import { useMyTasks, useNow, useVisibleTasks } from "@/hooks/use-data";
import { isTaskOverdue, isTerminal } from "@shared/domain";
import { useCurrentUser } from "@/stores/app-store";
import { useUI } from "@/stores/ui-store";

export default function MyTasksPage() {
  const me = useCurrentUser();
  const now = useNow(30_000);
  const tasks = useMyTasks();
  const all = useVisibleTasks({ includeArchived: true });
  const archived = useMemo(() => all.filter((t) => t.archived && t.assigneeIds.includes(me.id)), [all, me.id]);
  const openTaskForm = useUI((s) => s.openTaskForm);
  const open = tasks.filter((t) => !isTerminal(t.status));
  const overdue = open.filter((t) => isTaskOverdue(t, now)).length;
  return (
    <PageContainer>
      <PageHeader
        title="My Tasks"
        description={`${open.length} open${overdue ? ` · ${overdue} overdue` : ""} · sorted by deadline`}
        actions={
          <Button variant="primary" onClick={() => openTaskForm({ initial: { assigneeIds: [me.id] } })}>
            <Plus /> New task
          </Button>
        }
      />
      <TaskWorkspace
        tasks={tasks}
        archived={archived}
        now={now}
        viewKey="myTaskView"
        hideAssigneeFilter
        allowedViews={["list", "kanban", "calendar"]}
        emptyTitle="No tasks assigned to you"
      />
    </PageContainer>
  );
}
