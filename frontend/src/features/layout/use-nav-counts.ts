"use client";

import { useMemo } from "react";
import {
  useMyNotifications,
  useNow,
  useSharedQueries,
  useVisibleFollowUps,
  useVisibleQueries,
  useVisibleTasks,
} from "@/hooks/use-data";
import { followUpBucket, isQueryOpen } from "@shared/domain";
import { canReviewTask, isSuperAdmin } from "@shared/permissions";
import { useCurrentUser } from "@/stores/app-store";
import type { NavKey } from "@shared/permissions";

export function useNavCounts(): Partial<Record<NavKey, number>> {
  const me = useCurrentUser();
  const now = useNow(30_000);
  const followUps = useVisibleFollowUps();
  const tasks = useVisibleTasks();
  const queries = useVisibleQueries();
  const shared = useSharedQueries();
  const notifications = useMyNotifications();

  return useMemo(() => {
    const fu = followUps.filter((f) => {
      const b = followUpBucket(f, now);
      const mine =
        isSuperAdmin(me) || f.ownerId === me.id || f.relatedUserId === me.id || f.recipientIds.includes(me.id);
      return mine && (b === "today" || b === "overdue");
    }).length;
    const approvals = tasks.filter((t) => t.status === "submitted" && canReviewTask(me, t)).length;
    const help = isSuperAdmin(me)
      ? queries.filter((q) => isQueryOpen(q) && q.unreadForAdmin).length
      : queries.filter((q) => q.employeeId === me.id && q.unreadForEmployee).length +
        shared.filter((s) => s.status !== "resolved" && s.status !== "archived").length;
    const myTasks = tasks.filter(
      (t) =>
        t.assigneeIds.includes(me.id) &&
        !["completed", "cancelled"].includes(t.status) &&
        new Date(t.dueAt) <= new Date(now.getTime() + 86_400_000),
    ).length;
    return {
      "follow-ups": fu,
      approvals,
      "help-desk": help,
      notifications: notifications.filter((n) => !n.read).length,
      "my-tasks": myTasks,
    };
  }, [followUps, tasks, queries, shared, notifications, me, now]);
}
