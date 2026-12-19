"use client";

import { PageContainer, PageHeader } from "@/components/shared/page-header";
import { Card } from "@/components/ui/display";
import {
  Bell,
  Building2,
  Clock,
  Database,
  Globe,
  Layers,
  ListChecks,
  MessageSquareLock,
  Moon,
  Palette,
  ShieldCheck,
  Siren,
  Timer,
  UserCircle2,
  type AppIcon,
} from "@/components/ui/icons";
import { cn } from "@/lib/utils";
import { useCurrentUser } from "@/stores/app-store";
import { hasPermission } from "@shared/permissions";
import { useSearchParams } from "next/navigation";
import { usePanelRouter } from "@/lib/panel-navigation";

import {
  BrandingSettings,
  DepartmentsSettings,
  OrganizationSettings,
  RolesSettings,
  TimezoneSettings,
  WorkspacesSettings,
} from "@/features/settings/organization";
import {
  DataSettings,
  HoursSettings,
  NotificationsSettings,
  ProfileSettings,
  RemindersSettings,
  ThemeSettings,
} from "@/features/settings/preferences";
import { EscalationSettings, HelpdeskSettings, TasksSettings } from "@/features/settings/workflow";
interface Section {
  key: string;
  label: string;
  icon: AppIcon;
  panel: React.ComponentType;
  org?: boolean;
}

const SECTIONS: Section[] = [
  { key: "profile", panel: ProfileSettings, label: "Profile", icon: UserCircle2 },
  { key: "notifications", panel: NotificationsSettings, label: "Notifications", icon: Bell },
  { key: "reminders", panel: RemindersSettings, label: "Reminder preferences", icon: Timer },
  { key: "hours", panel: HoursSettings, label: "Working hours", icon: Clock },
  { key: "theme", panel: ThemeSettings, label: "Theme", icon: Moon },
  { key: "organization", panel: OrganizationSettings, label: "Organization", icon: Building2, org: true },
  { key: "workspaces", panel: WorkspacesSettings, label: "Workspaces", icon: Layers, org: true },
  { key: "departments", panel: DepartmentsSettings, label: "Departments", icon: Layers, org: true },
  { key: "roles", panel: RolesSettings, label: "Roles & permissions", icon: ShieldCheck, org: true },
  { key: "timezone", panel: TimezoneSettings, label: "Timezone & formats", icon: Globe, org: true },
  { key: "branding", panel: BrandingSettings, label: "Branding", icon: Palette, org: true },
  { key: "tasks", panel: TasksSettings, label: "Task defaults", icon: ListChecks, org: true },
  { key: "helpdesk", panel: HelpdeskSettings, label: "Help desk categories", icon: MessageSquareLock, org: true },
  { key: "escalation", panel: EscalationSettings, label: "Escalation rules", icon: Siren, org: true },
  { key: "data", panel: DataSettings, label: "Data settings", icon: Database },
];

export default function SettingsPage() {
  const me = useCurrentUser();
  const params = useSearchParams();
  const router = usePanelRouter();
  const org = hasPermission(me, "settings.organization");
  const sections = SECTIONS.filter((s) => !s.org || org);
  const active = sections.find((s) => s.key === params.get("section")) ?? sections[0]!;

  return (
    <PageContainer className="max-w-[1180px]">
      <PageHeader
        title="Settings"
        description={org ? "Personal preferences and organisation configuration." : "Your personal preferences."}
      />
      <div className="grid gap-5 lg:grid-cols-[230px_1fr]">
        <nav
          className="no-scrollbar -mx-4 flex gap-1 overflow-x-auto px-4 lg:mx-0 lg:flex-col lg:px-0"
          aria-label="Settings sections"
        >
          {sections.map((s, i) => (
            <div key={s.key} className="contents">
              {s.org && !sections[i - 1]?.org && (
                <p className="hidden px-3 pb-1 pt-4 text-[11px] font-medium uppercase tracking-wide text-fg-3 lg:block">
                  Organisation
                </p>
              )}
              <button
                onClick={() => router.replace(`/settings?section=${s.key}`, { scroll: false })}
                className={cn(
                  "flex h-9 shrink-0 items-center gap-2.5 rounded-[10px] px-3 text-[13px] transition-colors",
                  active.key === s.key
                    ? "bg-surface font-medium shadow-card ring-1 ring-line"
                    : "text-fg-2 hover:bg-hover",
                )}
              >
                <s.icon className={cn("size-4", active.key === s.key ? "text-brand" : "text-fg-3")} />
                {s.label}
              </button>
            </div>
          ))}
        </nav>
        <Card className="min-w-0 px-5 py-2 sm:px-6">
          <h2 className="border-b border-line py-4 text-[17px] font-medium">{active.label}</h2>
          <active.panel />
        </Card>
      </div>
    </PageContainer>
  );
}
