"use client";

import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/display";
import { Copy, UserPlus } from "@/components/ui/icons";
import { useAppStore } from "@/stores/app-store";
import { useUI } from "@/stores/ui-store";
import { fmtDateTime } from "@shared/dates";
import type { RegistrationRequest } from "@shared/types";

export function RegistrationLink() {
  const copy = async () => {
    const url = location.origin + "/employee/register";
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Registration form link copied", {
        description: ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname)
          ? "This local link works on this computer only."
          : "Employees can request access here. Review requests in Team Members.",
      });
    } catch {
      window.prompt("Copy the registration form link", url);
    }
  };
  return (
    <Button onClick={copy}>
      <Copy /> Copy registration URL
    </Button>
  );
}

export function RegistrationRequests({ review }: { review: (request: RegistrationRequest) => void }) {
  const requests = useAppStore((s) => s.registrationRequests);
  const dismiss = useAppStore((s) => s.dismissRegistration);
  if (!requests.length) return null;
  return (
    <Card className="mb-5">
      <CardHeader title="Registration requests" icon={UserPlus} count={requests.length} />
      <ul className="mt-2 max-h-80 divide-y divide-line overflow-y-auto px-4 sm:px-5">
        {requests.map((request) => (
          <li key={request.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="min-w-0">
              <p className="break-words text-sm font-medium">{request.name}</p>
              <p className="break-all text-[13px] text-fg-2">{request.email}</p>
              <p className="text-xs text-fg-3">{fmtDateTime(request.createdAt)}</p>
            </div>
            <div className="flex gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() =>
                  useUI.getState().askConfirm({
                    title: "Decline registration?",
                    description: `Remove the request from ${request.email}? They can apply again.`,
                    confirmLabel: "Decline",
                    tone: "danger",
                    onConfirm: () => dismiss(request.id),
                  })
                }
              >
                Decline
              </Button>
              <Button variant="soft" size="sm" onClick={() => review(request)}>
                Review
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}
