import { describe, expect, it } from "vitest";
import { userIndex, byAssignee, pendingByTask } from "@/lib/indexes";
import { workload } from "@/features/team/workload";
import { createActions } from "@shared/actions";
import { emptyData } from "@shared/actions/general";
import type { AppState } from "@shared/actions/types";
import { DEFAULT_WORKSPACE } from "@shared/config/organization";

function taskData() {
  const state: AppState = {
    ...emptyData(),
    currentUserId: "owner",
    workspace: DEFAULT_WORKSPACE,
    ...createActions(
      (change) => change(state),
      () => state,
    ),
  };
  const taskId = state.createTask({
    title: "Review",
    assigneeIds: ["one", "two"],
    dueAt: "2026-01-01T08:00:00Z",
    priority: "medium",
  });
  state.createFollowUp({ taskId, title: "Check progress", scheduledAt: "2026-01-01T07:00:00Z", priority: "medium" });
  return state;
}

describe("Team view", () => {
  it("reuses indexes until the corresponding collection changes", () => {
    const data = taskData();
    expect(userIndex(data.users)).toBe(userIndex(data.users));
    expect(byAssignee(data.tasks)).not.toBe(byAssignee([...data.tasks]));
    for (const task of data.tasks) {
      expect(pendingByTask(data.followUps).get(task.id)).toBe(1);
      for (const id of task.assigneeIds) expect(byAssignee(data.tasks).get(id)).toEqual([task]);
    }
  });

  it("excludes completed tasks from overdue counts", () => {
    const { tasks } = taskData();
    const now = new Date("2026-01-02T00:00:00Z");
    expect(workload(tasks, now)).toMatchObject({ pending: 1, overdue: 1 });
    tasks[0].status = "completed";
    expect(workload(tasks, now)).toMatchObject({ completed: 1, overdue: 0, pending: 0 });
  });
});
