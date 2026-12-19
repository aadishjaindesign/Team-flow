import type { FollowUp, Task, User } from "@shared/types";

// A store update replaces the changed array, so all task cards can share an
// index until the array changes. Old arrays can be garbage collected.
function indexBySource<T extends object, R>(build: (source: T) => R) {
  const cache = new WeakMap<T, R>();
  return (source: T) => {
    let value = cache.get(source);
    if (value === undefined) {
      value = build(source);
      cache.set(source, value);
    }
    return value;
  };
}

export const userIndex = indexBySource((users: User[]) => Object.fromEntries(users.map((u) => [u.id, u])));
export const pendingByTask = indexBySource((items: FollowUp[]) => {
  const counts = new Map<string, number>();
  for (const f of items) if (f.taskId && f.status === "pending") counts.set(f.taskId, (counts.get(f.taskId) ?? 0) + 1);
  return counts;
});

export const byAssignee = indexBySource((tasks: Task[]) => {
  const groups = new Map<string, Task[]>();
  for (const task of tasks)
    for (const id of task.assigneeIds) {
      if (!groups.has(id)) groups.set(id, []);
      groups.get(id)!.push(task);
    }
  return groups;
});
