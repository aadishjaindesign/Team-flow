"use client";

import { ArrowLeft, Eye, EyeOff, ListChecks, Lock, Share2 } from "@/components/ui/icons";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/controls";
import { Avatar } from "@/components/ui/display";
import { Field, Select, Textarea } from "@/components/ui/form";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/overlay";
import { useUsersMap } from "@/hooks/use-data";
import { cn, truncate } from "@/lib/utils";
import { useAppStore, useSaveAction } from "@/stores/app-store";
import { useUI } from "@/stores/ui-store";
import type { Query } from "@shared/types";

export function DelegationDialog({
  query,
  open,
  onOpenChange,
}: {
  query: Query;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const [step, setStep] = useState<"choose" | "share">("choose");
  const openTaskForm = useUI((s) => s.openTaskForm);
  const close = () => {
    onOpenChange(false);
    setTimeout(() => setStep("choose"), 200);
  };
  return (
    <Dialog open={open} onOpenChange={(o) => (o ? onOpenChange(true) : close())}>
      <DialogContent size="lg">
        {step === "choose" ? (
          <>
            <DialogHeader>
              <DialogTitle>Delegate {query.code}</DialogTitle>
              <DialogDescription>
                Choose how much another team member should know. Private admin notes are never shared.
              </DialogDescription>
            </DialogHeader>
            <DialogBody className="grid gap-3 pb-6 sm:grid-cols-2">
              <button
                onClick={() => setStep("share")}
                className="flex flex-col gap-3 rounded-[16px] border border-line p-4 text-left transition-colors hover:border-ink hover:bg-surface-2"
              >
                <span className="flex size-10 items-center justify-center rounded-[12px] bg-info-soft text-info">
                  <Share2 className="size-5" />
                </span>
                <span>
                  <span className="block text-[11px] font-semibold uppercase tracking-wide text-fg-3">Option A</span>
                  <span className="block text-[15px] font-medium">Share & assign query</span>
                </span>
                <span className="text-[13px] leading-relaxed text-fg-2">
                  The selected person sees <strong className="font-medium text-fg">only the details you tick</strong>.
                  You preview exactly what is shared before confirming.
                </span>
              </button>
              <button
                onClick={() => {
                  close();
                  openTaskForm({
                    resolutionForQueryId: query.id,
                    initial: {
                      priority: query.priority,
                      dueAt: query.resolutionDeadline,
                      workspaceId: query.workspaceId,
                    },
                  });
                }}
                className="flex flex-col gap-3 rounded-[16px] border border-ink/70 bg-surface-2 p-4 text-left transition-colors hover:border-ink"
              >
                <span className="flex size-10 items-center justify-center rounded-[12px] bg-ink text-ink-fg">
                  <ListChecks className="size-5" />
                </span>
                <span>
                  <span className="block text-[11px] font-semibold uppercase tracking-wide text-fg-3">
                    Option B · most private
                  </span>
                  <span className="block text-[15px] font-medium">Create confidential resolution task</span>
                </span>
                <span className="text-[13px] leading-relaxed text-fg-2">
                  Write a separate task. The assignee <strong className="font-medium text-fg">never sees</strong> the
                  query, the employee&apos;s identity or the conversation. Track it from here.
                </span>
                <span className="rounded-[10px] bg-surface px-3 py-2 text-xs text-fg-2">
                  e.g. “Check and resolve the performance issue on the editing workstation.”
                </span>
              </button>
            </DialogBody>
          </>
        ) : (
          <ShareStep query={query} onBack={() => setStep("choose")} onDone={close} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function ShareStep({ query, onBack, onDone }: { query: Query; onBack: () => void; onDone: () => void }) {
  const users = useAppStore((s) => s.users);
  const usersMap = useUsersMap();
  const { save, saving } = useSaveAction();
  const shareQuery = useAppStore((s) => s.shareQuery);
  const candidates = users.filter(
    (u) =>
      u.status === "active" &&
      u.role !== "super_admin" &&
      u.id !== query.employeeId &&
      u.workspaceIds.includes(query.workspaceId),
  );
  const [assigneeId, setAssigneeId] = useState(candidates[0]?.id ?? "");
  const [share, setShare] = useState({
    title: true,
    description: false,
    employeeIdentity: false,
    category: true,
    attachmentIds: [] as string[],
    messageIds: [] as string[],
  });
  const [instructions, setInstructions] = useState("");
  const [error, setError] = useState<string>();
  const assignee = usersMap[assigneeId];
  const toggleList = (key: "attachmentIds" | "messageIds", id: string) =>
    setShare((s) => ({ ...s, [key]: s[key].includes(id) ? s[key].filter((x) => x !== id) : [...s[key], id] }));

  return (
    <>
      <DialogHeader>
        <button
          onClick={onBack}
          className="mb-1 flex items-center gap-1 self-start text-xs font-medium text-fg-2 hover:text-fg"
        >
          <ArrowLeft className="size-3.5" /> Back
        </button>
        <DialogTitle>Share & assign {query.code}</DialogTitle>
        <DialogDescription>Tick only what is necessary to resolve the issue.</DialogDescription>
      </DialogHeader>
      <DialogBody className="grid gap-5 md:grid-cols-2">
        <div className="flex flex-col gap-4">
          <Field label="Assign to">
            <Select value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)}>
              {candidates.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} — {u.title}
                </option>
              ))}
            </Select>
          </Field>
          <div>
            <p className="mb-1 text-[13px] font-medium">Information to share</p>
            <ShareRow
              checked={share.title}
              onChange={() => setShare((s) => ({ ...s, title: !s.title }))}
              label="Query title"
              preview={query.title}
            />
            <ShareRow
              checked={share.category}
              onChange={() => setShare((s) => ({ ...s, category: !s.category }))}
              label="Category"
              preview={query.category}
            />
            <ShareRow
              checked={share.description}
              onChange={() => setShare((s) => ({ ...s, description: !s.description }))}
              label="Original description"
              preview={truncate(query.description, 70)}
            />
            <ShareRow
              checked={share.employeeIdentity}
              onChange={() => setShare((s) => ({ ...s, employeeIdentity: !s.employeeIdentity }))}
              label="Employee identity"
              preview={`${usersMap[query.employeeId]?.name} — leave unticked to keep them anonymous`}
            />
            {query.attachments.map((a) => (
              <ShareRow
                key={a.id}
                checked={share.attachmentIds.includes(a.id)}
                onChange={() => toggleList("attachmentIds", a.id)}
                label={`Attachment: ${a.name}`}
              />
            ))}
            {query.messages
              .filter((m) => m.kind !== "system")
              .map((m) => (
                <ShareRow
                  key={m.id}
                  checked={share.messageIds.includes(m.id)}
                  onChange={() => toggleList("messageIds", m.id)}
                  label={`Message from ${usersMap[m.authorId]?.name}`}
                  preview={truncate(m.body, 70)}
                />
              ))}
          </div>
          <Field label="Instructions for the assignee" error={error} required>
            <Textarea
              rows={3}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="What should they do, and by when?"
            />
          </Field>
        </div>

        <div className="flex flex-col gap-3 rounded-[16px] border border-line bg-surface-2 p-4">
          <p className="flex items-center gap-2 text-[13px] font-medium">
            <Eye className="size-4" /> {assignee?.name ?? "The assignee"} will see exactly this
          </p>
          <div className="flex flex-col gap-2 rounded-[12px] border border-line bg-surface p-3 text-[13px]">
            <p className="text-xs text-fg-3">{query.code} · shared by the Super Admin</p>
            {share.title ? (
              <p className="font-medium">{query.title}</p>
            ) : (
              <p className="italic text-fg-3">Title hidden</p>
            )}
            {share.category && <p className="text-xs text-fg-2">{query.category}</p>}
            {share.employeeIdentity ? (
              <p className="flex items-center gap-1.5 text-xs">
                <Avatar user={usersMap[query.employeeId]} size={18} /> Raised by {usersMap[query.employeeId]?.name}
              </p>
            ) : (
              <p className="text-xs italic text-fg-3">Employee identity hidden</p>
            )}
            {share.description && <p className="whitespace-pre-wrap text-fg-2">{query.description}</p>}
            {query.attachments
              .filter((a) => share.attachmentIds.includes(a.id))
              .map((a) => (
                <p key={a.id} className="text-xs">
                  📎 {a.name}
                </p>
              ))}
            {query.messages
              .filter((m) => share.messageIds.includes(m.id))
              .map((m) => (
                <p key={m.id} className="rounded-lg bg-hover px-2 py-1.5 text-xs">
                  {usersMap[m.authorId]?.name}: {m.body}
                </p>
              ))}
            {instructions.trim() && (
              <p className="rounded-lg bg-info-soft px-2 py-1.5 text-xs text-info">
                Instructions: {instructions.trim()}
              </p>
            )}
          </div>
          <div className="flex flex-col gap-1.5 text-xs text-fg-2">
            <p className="flex items-center gap-1.5">
              <EyeOff className="size-3.5" /> Never shared: private admin notes, unticked messages and fields.
            </p>
            <p className="flex items-center gap-1.5">
              <Lock className="size-3.5" /> Their updates come back to you only — not to the employee.
            </p>
          </div>
        </div>
      </DialogBody>
      <DialogFooter>
        <Button variant="ghost" onClick={onBack}>
          Back
        </Button>
        <Button
          variant="primary"
          disabled={saving || !assigneeId}
          onClick={async () => {
            if (instructions.trim().length < 5) return setError("Add short instructions");
            if (!(await save(() => shareQuery(query.id, { assigneeId, share, instructions })))) return;
            toast.success(`Shared selected details with ${assignee?.name}`);
            onDone();
          }}
          className={cn(!assigneeId && "opacity-50")}
        >
          <Share2 /> Share selected details
        </Button>
      </DialogFooter>
    </>
  );
}

function ShareRow({
  checked,
  onChange,
  label,
  preview,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
  preview?: string;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-[10px] px-2 py-2 hover:bg-hover">
      <Checkbox checked={checked} onCheckedChange={onChange} className="mt-0.5" />
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] font-medium">{label}</span>
        {preview && <span className="block truncate text-xs text-fg-3">{preview}</span>}
      </span>
    </label>
  );
}
