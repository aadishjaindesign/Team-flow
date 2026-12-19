"use client";

import { AlertTriangle } from "@/components/ui/icons";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/overlay";
import { cn } from "@/lib/utils";
import { useUI } from "@/stores/ui-store";

/** Single global confirmation dialog driven by useUI().askConfirm(). */
export function ConfirmDialog() {
  const confirm = useUI((s) => s.confirm);
  const close = useUI((s) => s.closeConfirm);
  const danger = confirm?.tone === "danger";
  return (
    <Dialog
      open={!!confirm}
      onOpenChange={(o) => {
        if (!o) {
          confirm?.onCancel?.();
          close();
        }
      }}
    >
      <DialogContent size="sm" hideClose>
        <DialogHeader className="flex-row items-start gap-3 pr-6">
          <span
            className={cn(
              "flex size-10 shrink-0 items-center justify-center rounded-full",
              danger ? "bg-error-soft text-error" : "bg-hover text-fg-2",
            )}
          >
            <AlertTriangle className="size-5" />
          </span>
          <div className="flex flex-col gap-1">
            <DialogTitle>{confirm?.title}</DialogTitle>
            {confirm?.description && <DialogDescription>{confirm.description}</DialogDescription>}
          </div>
        </DialogHeader>
        <DialogFooter className="mt-3">
          <Button
            variant="ghost"
            onClick={() => {
              confirm?.onCancel?.();
              close();
            }}
          >
            {confirm?.cancelLabel ?? "Cancel"}
          </Button>
          <Button
            variant={danger ? "danger" : "dark"}
            onClick={() => {
              // A double click lands before React re-renders: run each confirmation once.
              const current = useUI.getState().confirm;
              if (!current || current !== confirm) return;
              close();
              current.onConfirm();
            }}
          >
            {confirm?.confirmLabel ?? "Confirm"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
