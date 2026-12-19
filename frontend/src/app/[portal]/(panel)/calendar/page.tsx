"use client";

import { Plus } from "@/components/ui/icons";
import { PageContainer, PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { CalendarView } from "@/features/calendar/calendar-view";
import { useUI } from "@/stores/ui-store";

export default function CalendarPage() {
  const openFollowUpForm = useUI((s) => s.openFollowUpForm);
  return (
    <PageContainer>
      <PageHeader
        title="Calendar"
        description="Deadlines, follow-ups, reminders and resolution deadlines. Click an event to open or reschedule it."
        actions={
          <Button variant="primary" onClick={() => openFollowUpForm()}>
            <Plus /> Add follow-up
          </Button>
        }
      />
      <CalendarView />
    </PageContainer>
  );
}
