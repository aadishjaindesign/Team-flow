"use client";

import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { LogoMark } from "@/components/shared/logo";
import { SearchCommand } from "@/components/shared/search-command";
import { TooltipProvider } from "@/components/ui/overlay";
import { FollowUpAlerts } from "@/features/follow-ups/follow-up-alerts";
import { FollowUpDetailDialog } from "@/features/follow-ups/follow-up-details";
import { FollowUpFormDialog } from "@/features/follow-ups/follow-up-form";
import { RescheduleDialog } from "@/features/follow-ups/reschedule-dialog";
import { QueryFormDialog } from "@/features/help-desk/query-form-dialog";
import { NoteFormDialog, ReminderFormDialog } from "@/features/notes/note-dialogs";
import { PushProvider } from "@/features/notifications/push-toggle";
import { ReminderRunner } from "@/features/notifications/reminder-runner";
import { ProjectFormDialog } from "@/features/projects/project-form-dialog";
import { ReviewDialog, SubmitWorkDialog } from "@/features/tasks/submission-dialogs";
import { TaskDetailDrawer } from "@/features/tasks/task-detail-drawer";
import { TaskFormDialog } from "@/features/tasks/task-form-dialog";
import { useAppStore, useUserSettings } from "@/stores/app-store";
import { IconContext } from "@phosphor-icons/react/dist/lib/context";
import { setDateConfig } from "@shared/dates";
import { Suspense, useEffect } from "react";
import { Toaster } from "sonner";
import { MobileNav } from "./mobile-nav";
import { Sidebar } from "./sidebar";
import { Topbar } from "./topbar";

import { redirect } from "next/navigation";
import { usePortal } from "@/lib/panel-navigation";
import { useSession } from "@/hooks/use-session";

function ThemeAndLocale() {
  const settings = useUserSettings();
  const org = useAppStore((s) => s.orgSettings);
  // Apply locale synchronously so the first render uses the right timezone/format.
  setDateConfig(org);

  useEffect(() => {
    const root = document.documentElement;
    localStorage.setItem("teamflow-theme", settings.theme);
    const apply = () => {
      const dark =
        settings.theme === "dark" ||
        (settings.theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
      root.classList.toggle("dark", dark);
    };
    apply();
    if (settings.theme !== "system") return;
    const m = window.matchMedia("(prefers-color-scheme: dark)");
    m.addEventListener("change", apply);
    return () => m.removeEventListener("change", apply);
  }, [settings.theme]);

  useEffect(() => {
    const root = document.documentElement;
    if (org.accentColor && org.accentColor.toUpperCase() !== "#E51E25") {
      root.style.setProperty("--brand", org.accentColor);
      root.style.setProperty("--brand-hover", `color-mix(in srgb, ${org.accentColor} 86%, black)`);
    } else {
      root.style.removeProperty("--brand");
      root.style.removeProperty("--brand-hover");
    }
  }, [org.accentColor]);
  return null;
}

function ShellSkeleton() {
  return (
    <div className="flex h-dvh items-center justify-center" aria-busy="true" aria-label="Loading TeamFlow">
      <div className="flex flex-col items-center gap-4">
        <LogoMark size={44} className="animate-pulse" />
        <p className="text-sm text-fg-3">Loading your workspace…</p>
      </div>
    </div>
  );
}

const filledIcons = { weight: "fill" } as const;

export function AppShell({ children }: { children: React.ReactNode }) {
  const phase = useSession();
  const portal = usePortal();
  const theme = useUserSettings().theme;
  if (phase === "loading") return <ShellSkeleton />;
  if (phase !== "ready") redirect(`/${portal}/login`);

  return (
    <IconContext.Provider value={filledIcons}>
      <PushProvider>
        <TooltipProvider>
          <ThemeAndLocale />
          <div className="flex h-dvh overflow-hidden">
            <Sidebar />
            <div className="flex min-w-0 flex-1 flex-col">
              <Topbar />
              <main id="main" className="scrollbar-thin flex-1 overflow-y-auto pb-24 lg:pb-10">
                <Suspense fallback={null}>{children}</Suspense>
              </main>
            </div>
          </div>
          <MobileNav />

          {/* Global, URL-independent overlays */}
          <TaskDetailDrawer />
          <TaskFormDialog />
          <SubmitWorkDialog />
          <ReviewDialog />
          <FollowUpFormDialog />
          <FollowUpDetailDialog />
          <RescheduleDialog />
          <QueryFormDialog />
          <NoteFormDialog />
          <ReminderFormDialog />
          <ProjectFormDialog />
          <SearchCommand />
          <ConfirmDialog />
          <FollowUpAlerts />
          <ReminderRunner />
          <Toaster
            position="top-center"
            duration={2600}
            visibleToasts={2}
            closeButton
            theme={theme === "system" ? "system" : theme}
            toastOptions={{
              classNames: {
                toast: "!rounded-[14px] !border-line !bg-surface !text-fg !shadow-pop !font-sans",
                description: "!text-fg-2",
                actionButton: "!bg-ink !text-ink-fg",
              },
            }}
          />
        </TooltipProvider>
      </PushProvider>
    </IconContext.Provider>
  );
}
