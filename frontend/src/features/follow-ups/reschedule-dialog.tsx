"use client";

import { Button } from "@/components/ui/button";
import { DateTimeField } from "@/components/ui/date-time";
import { Field, Input } from "@/components/ui/form";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/overlay";
import { useAppStore } from "@/stores/app-store";
import { useUI } from "@/stores/ui-store";
import { fmtRelativeDateTime } from "@shared/dates";
import { followUpDueAt } from "@shared/domain";
import { useState } from "react";
import { toast } from "sonner";

export function RescheduleDialog() {
  const id = useUI((s) => s.rescheduleFollowUpId);
  const mode = useUI((s) => s.rescheduleMode);
  const setReschedule = useUI((s) => s.setReschedule);
  const f = useAppStore((s) => s.followUps.find((x) => x.id === id));
  const reschedule = useAppStore((s) => s.rescheduleFollowUp);
  const snoozeUntil = useAppStore((s) => s.snoozeFollowUpUntil);
  const [at, setAt] = useState<string>();
  const [reason, setReason] = useState("");
  const close = () => {
    setReschedule(undefined);
    setAt(undefined);
    setReason("");
  };
  if (!f) return null;
  const value = at ?? followUpDueAt(f);
  return (
    <Dialog open={!!id} onOpenChange={(o) => !o && close()}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>{mode === "snooze" ? "Snooze until…" : "Reschedule follow-up"}</DialogTitle>
          <DialogDescription>{f.title}</DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-4">
          <Field label="New date & time">
            <DateTimeField value={value} onChange={setAt} />
          </Field>
          {mode === "reschedule" && (
            <Field label="Reason (optional)">
              <Input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Employee on leave today"
              />
            </Field>
          )}
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={() => {
              if (new Date(value) <= new Date()) return toast.error("Choose a time in the future");
              if (mode === "snooze") snoozeUntil(f.id, value);
              else reschedule(f.id, value, reason || undefined);
              toast.success(mode === "snooze" ? "Snoozed" : "Rescheduled", { description: fmtRelativeDateTime(value) });
              close();
            }}
          >
            {mode === "snooze" ? "Snooze" : "Reschedule"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
