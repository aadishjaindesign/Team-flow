import {
  BarChart3,
  Bell,
  CalendarDays,
  CheckSquare,
  FolderKanban,
  Inbox,
  LayoutDashboard,
  ListTodo,
  type AppIcon,
  MessageSquareLock,
  Settings,
  StickyNote,
  Timer,
  Users,
} from "@/components/ui/icons";
import type { NavKey } from "@shared/permissions";

export interface NavItem {
  key: NavKey;
  label: string;
  href: string;
  icon: AppIcon;
  /** Label override for non-admin roles. */
  employeeLabel?: string;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    label: "Workspace",
    items: [
      { key: "dashboard", label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
      { key: "my-tasks", label: "My Tasks", href: "/my-tasks", icon: CheckSquare },
      { key: "tasks", label: "Team Tasks", href: "/tasks", icon: ListTodo },
      { key: "follow-ups", label: "Follow-Ups", href: "/follow-ups", icon: Timer },
    ],
  },
  {
    label: "Management",
    items: [
      { key: "calendar", label: "Calendar", href: "/calendar", icon: CalendarDays },
      { key: "projects", label: "Projects", href: "/projects", icon: FolderKanban },
      { key: "team", label: "Team Members", href: "/team", icon: Users },
      { key: "approvals", label: "Approvals", href: "/approvals", icon: Inbox },
    ],
  },
  {
    label: "Communication",
    items: [
      {
        key: "help-desk",
        label: "Private Help Desk",
        href: "/help-desk",
        icon: MessageSquareLock,
        employeeLabel: "Ask Admin",
      },
      { key: "notifications", label: "Notifications", href: "/notifications", icon: Bell },
      { key: "notes", label: "Quick Notes", href: "/notes", icon: StickyNote },
    ],
  },
  {
    label: "Administration",
    items: [
      { key: "reports", label: "Reports", href: "/reports", icon: BarChart3 },
      { key: "settings", label: "Settings", href: "/settings", icon: Settings },
    ],
  },
];
