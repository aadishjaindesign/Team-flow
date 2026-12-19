import type { Task } from "@shared/types";
import { isTaskOverdue, isTerminal } from "@shared/domain";

export function workload(tasks: Task[], now: Date) {
  let pending = 0,
    completed = 0,
    overdue = 0;
  for (const task of tasks) {
    if (task.status === "completed") completed++;
    if (!isTerminal(task.status)) {
      pending++;
      if (isTaskOverdue(task, now)) overdue++;
    }
  }
  return {
    assigned: tasks.length,
    pending,
    completed,
    overdue,
    level: pending >= 5 ? "High" : pending >= 3 ? "Balanced" : "Light",
  };
}
