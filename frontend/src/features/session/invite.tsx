"use client";
import { INVITE_HOURS } from "@shared/config/limits";

import { useState } from "react";
import { toast } from "sonner";
import { api, errorText } from "@/api/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/overlay";

export interface Invite {
  email: string;
  link: string;
}

export async function createInvite(userId: string, email: string): Promise<Invite | undefined> {
  try {
    const { data } = await api.post("/session", { action: "invite", userId, email });
    return { email, link: location.origin + "/employee/register#invite=" + data.invite };
  } catch (e) {
    toast.error(errorText(e));
  }
}

export function InviteDialog({ invite, close }: { invite?: Invite; close: () => void }) {
  const [copied, setCopied] = useState(false);
  if (!invite) return null;
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) {
          setCopied(false);
          close();
        }
      }}
    >
      <DialogContent size="sm" aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>Employee registration link</DialogTitle>
        </DialogHeader>
        <DialogBody className="space-y-3">
          <p className="break-words text-sm">
            Share this one-time link privately with <strong>{invite.email}</strong>. They can set their password within{" "}
            {INVITE_HOURS} hours.
          </p>
          <Input aria-label="Invite link" value={invite.link} readOnly onFocus={(e) => e.currentTarget.select()} />
          <p className="break-words text-sm">
            After registration, sign in at <strong>{location.origin}/employee/login</strong>
          </p>
          <p className="text-xs text-fg-3">No email was sent. Creating another link expires this one.</p>
          {["localhost", "127.0.0.1", "[::1]"].includes(location.hostname) && (
            <p className="text-xs text-warning">
              This local link works on this computer. Use your HTTPS site to invite people on other devices.
            </p>
          )}
        </DialogBody>
        <DialogFooter>
          <Button onClick={close}>Done</Button>
          <Button
            variant="primary"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(invite.link);
                setCopied(true);
              } catch {
                toast.info("Select and copy the link above.");
              }
            }}
          >
            {copied ? "Copied" : "Copy link"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
