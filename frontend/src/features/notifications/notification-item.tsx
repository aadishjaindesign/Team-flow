"use client";

import {
  AlarmClock,
  AtSign,
  Bell,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileWarning,
  MessageCircle,
  MessageSquareLock,
  RotateCcw,
  Siren,
  Timer,
  UserPlus,
  type AppIcon,
} from "@/components/ui/icons";
import { usePanelRouter } from "@/lib/panel-navigation";
import { useCallback } from "react";
import { timeAgo } from "@shared/dates";
import { cn } from "@/lib/utils";
import { useAppStore } from "@/stores/app-store";
import { useUI } from "@/stores/ui-store";
import type { Notification, NotificationLink, NotificationType } from "@shared/types";

const ICONS: Record<NotificationType, { icon: AppIcon; tone: string }> = {
  task_assigned: { icon: UserPlus, tone: "bg-info-soft text-info" },
  deadline_upcoming: { icon: Clock, tone: "bg-warning-soft text-warning" },
  task_overdue: { icon: FileWarning, tone: "bg-brand-soft text-brand" },
  followup_due: { icon: Timer, tone: "bg-brand-soft text-brand" },
  followup_missed: { icon: Timer, tone: "bg-warning-soft text-warning" },
  query_new: { icon: MessageSquareLock, tone: "bg-brand-soft text-brand" },
  query_reply: { icon: MessageSquareLock, tone: "bg-info-soft text-info" },
  query_assigned: {
    icon: MessageSquareLock,
    tone: "bg-[#f1ebfe] text-[#6d28d9] dark:bg-[#7c3aed]/20 dark:text-[#c4b5fd]",
  },
  query_deadline: { icon: Clock, tone: "bg-brand-soft text-brand" },
  task_submitted: {
    icon: ClipboardCheck,
    tone: "bg-[#f1ebfe] text-[#6d28d9] dark:bg-[#7c3aed]/20 dark:text-[#c4b5fd]",
  },
  task_approved: { icon: CheckCircle2, tone: "bg-success-soft text-success" },
  revision_requested: { icon: RotateCcw, tone: "bg-warning-soft text-warning" },
  mention: { icon: AtSign, tone: "bg-info-soft text-info" },
  comment: { icon: MessageCircle, tone: "bg-hover text-fg-2" },
  reminder: { icon: AlarmClock, tone: "bg-warning-soft text-warning" },
  escalation: { icon: Siren, tone: "bg-brand-soft text-brand" },
  system: { icon: Bell, tone: "bg-hover text-fg-2" },
};

export function useOpenLink() {
  const router = usePanelRouter();
  const openTask = useUI((s) => s.openTask);
  return useCallback(
    (link?: NotificationLink) => {
      if (!link) return;
      switch (link.kind) {
        case "task":
          openTask(link.id);
          break;
        case "followup":
          router.push(`/follow-ups?focus=${link.id}`);
          break;
        case "query": {
          const state = useAppStore.getState();
          const query = state.queries.find((q) => q.id === link.id);
          const shared = query?.accessGrants.some((g) => g.grantedTo === state.currentUserId && !g.revokedAt);
          router.push(`/help-desk?${shared ? "shared" : "q"}=${link.id}`);
          break;
        }
        case "project":
          router.push(`/projects?id=${link.id}`);
          break;
        case "note":
          router.push(`/notes?focus=${link.id}`);
          break;
        case "reminder":
          router.push(`/notes?tab=reminders`);
          break;
        case "page":
          router.push(link.id);
          break;
      }
    },
    [router, openTask],
  );
}

export function NotificationItem({ n, compact, onOpen }: { n: Notification; compact?: boolean; onOpen?: () => void }) {
  const markRead = useAppStore((s) => s.markNotificationRead);
  const open = useOpenLink();
  const meta = ICONS[n.type] ?? ICONS.system;
  const Icon = meta.icon;
  return (
    <button
      onClick={() => {
        onOpen?.();
        if (!n.read) markRead(n.id);
        open(n.link);
      }}
      className={cn(
        "group flex w-full items-start gap-3 rounded-[12px] text-left transition-colors hover:bg-hover",
        compact ? "p-2.5" : "p-3",
      )}
    >
      <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-[10px]", meta.tone)}>
        <Icon className="size-[18px]" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className={cn("block text-[13px] leading-snug", n.read ? "text-fg-2" : "font-medium text-fg")}>
          {n.title}
        </span>
        {n.body && <span className="mt-0.5 block truncate text-xs text-fg-3">{n.body}</span>}
        <span className="mt-1 block text-[11px] text-fg-3">{timeAgo(n.createdAt)}</span>
      </span>
      {!n.read && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-brand" aria-label="Unread" />}
    </button>
  );
}
