import { createActions } from "@shared/actions";
import { emptyData } from "@shared/actions/general";
import { buildTask } from "@shared/actions/tasks";
import type { AppData, AppState } from "@shared/actions/types";
import { DEFAULT_DEPARTMENT, DEFAULT_WORKSPACE, OWNER_DEPARTMENT } from "@shared/config/organization";
import type { RoleKey, User } from "@shared/types";

// In-memory records for permission and workflow tests only.
export function workflowData(): AppData {
  const now = new Date().toISOString();
  const dueAt = new Date(Date.now() + 86_400_000).toISOString();
  const user = (id: string, role: RoleKey = "employee"): User => ({
    id,
    name: id,
    email: id + "@example.test",
    title: id,
    role,
    status: "active",
    joinedAt: now,
    avatarColor: "blue",
    workspaceIds: [DEFAULT_WORKSPACE],
    departmentId: role === "super_admin" ? OWNER_DEPARTMENT : DEFAULT_DEPARTMENT,
    managedDepartmentIds: role === "manager" ? [DEFAULT_DEPARTMENT] : [],
  });
  const data = emptyData();
  const state: AppState = {
    ...data,
    ...createActions(
      (change) => change(state),
      () => state,
    ),
    users: [
      user("admin", "super_admin"),
      user("manager", "manager"),
      user("designer"),
      user("developer"),
      user("editor"),
      user("requester"),
      user("colleague"),
    ],
    currentUserId: "admin",
  };
  function task(id: string, assignee: string) {
    const record = buildTask(state, { title: id, assigneeIds: [assignee], dueAt, priority: "medium" });
    record.id = id;
    state.tasks.push(record);
    return record;
  }
  task("t_brochure", "designer").approvalRequired = true;
  task("t_site_build", "developer");
  task("t_course_site", "developer");
  const repeat = task("t_gmb", "colleague");
  repeat.recurrence = { frequency: "daily" };
  repeat.checklist.push({ id: "check", text: "Check", done: true });
  state.currentUserId = "designer";
  state.submitTask("t_brochure", { notes: "Draft", links: [], attachments: [] });
  state.currentUserId = "requester";
  for (const id of ["q_guidelines", "q_workload"]) {
    state.submitQuery({ title: id, description: "Private", category: "Other", priority: "medium", attachments: [] });
    state.queries[0].id = id;
  }
  state.currentUserId = "admin";
  state.createResolutionTask("q_workload", { title: "Review", assigneeIds: ["developer"], dueAt, priority: "medium" });
  state.createFollowUp({ title: "Check", queryId: "q_workload", scheduledAt: dueAt, priority: "medium" });
  state.followUps[0].id = "f_query_ws";
  state.addAdminNote({ queryId: "q_workload", body: "Private note" });
  state.createNote({ title: "Admin", body: "Personal" });
  // Strip actions so snapshots remain serializable and tests can clone them.
  return {
    ...data,
    users: state.users,
    tasks: state.tasks,
    queries: state.queries,
    followUps: state.followUps,
    adminNotes: state.adminNotes,
    notes: state.notes,
    currentUserId: state.currentUserId,
    queryCounter: state.queryCounter,
    notifications: [],
  };
}
