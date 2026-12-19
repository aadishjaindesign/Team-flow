"use client";

import { Bell, CheckCheck, Settings2 } from "@/components/ui/icons";
import { PanelLink as Link } from "@/lib/panel-navigation";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { PushPrompt } from "@/features/notifications/push-toggle";
import { PageContainer, PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/controls";
import { Card, EmptyState } from "@/components/ui/display";
import { NotificationItem, useOpenLink } from "@/features/notifications/notification-item";
import { useMyNotifications } from "@/hooks/use-data";
import { useAppStore } from "@/stores/app-store";
import type { NotificationCategory } from "@shared/types";

type Tab = "all" | "unread" | NotificationCategory;

export default function NotificationsPage() {
  const all = useMyNotifications();
  const open = useOpenLink();
  const id = useSearchParams().get("open");
  const handled = useRef<string | null>(null);
  // Resolve the opaque notification ID against the current account's filtered inbox.
  useEffect(() => {
    if (!id || handled.current === id) return;
    const item = all.find((n) => n.id === id);
    if (!item) return;
    handled.current = id;
    window.history.replaceState(null, "", location.pathname);
    if (!item.read) useAppStore.getState().markNotificationRead(item.id);
    open(item.link);
  }, [id, all, open]);
  const markAll = useAppStore((s) => s.markAllNotificationsRead);
  const [tab, setTab] = useState<Tab>("all");
  const list = all.filter((n) => (tab === "all" ? true : tab === "unread" ? !n.read : n.category === tab));
  const count = (t: Tab) => all.filter((n) => (t === "unread" ? !n.read : n.category === t)).length;
  return (
    <PageContainer className="max-w-[900px]">
      <PageHeader
        title="Notifications"
        description="Live task updates, reminders and messages for your account."
        actions={
          <>
            <Button variant="ghost" asChild>
              <Link href="/settings?section=notifications">
                <Settings2 /> Preferences
              </Link>
            </Button>
            <Button
              variant="secondary"
              onClick={() => markAll(tab === "all" || tab === "unread" ? undefined : tab)}
              disabled={!list.some((n) => !n.read)}
            >
              <CheckCheck /> Mark all as read
            </Button>
          </>
        }
      />
      <PushPrompt />
      <Segmented
        className="mb-4"
        value={tab}
        onChange={setTab}
        options={[
          { value: "all", label: "All", count: all.length },
          { value: "unread", label: "Unread", count: count("unread") },
          { value: "tasks", label: "Tasks", count: count("tasks") },
          { value: "followups", label: "Follow-Ups", count: count("followups") },
          { value: "helpdesk", label: "Help Desk", count: count("helpdesk") },
          { value: "approvals", label: "Approvals", count: count("approvals") },
        ]}
      />
      <Card className="p-2">
        {list.length === 0 ? (
          <EmptyState icon={Bell} title="Nothing here" description="You're all caught up." />
        ) : (
          list.map((n) => <NotificationItem key={n.id} n={n} />)
        )}
      </Card>
    </PageContainer>
  );
}
