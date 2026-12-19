"use client";

import { AttachmentChips } from "@/components/shared/attachment-chips";

import { CheckCircle2, ExternalLink, Link2, Paperclip, RotateCcw, Send, X } from "@/components/ui/icons";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DateTimeField } from "@/components/ui/date-time";
import { Avatar } from "@/components/ui/display";
import { Field, Textarea } from "@/components/ui/form";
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
import { fmtRelativeDateTime } from "@shared/dates";
import { canReviewTask } from "@shared/permissions";
import { useUploads } from "@/hooks/use-uploads";
import { useAppStore, useCurrentUser, useSaveAction } from "@/stores/app-store";
import { useUI } from "@/stores/ui-store";
import type { Attachment, Submission } from "@shared/types";

export function SubmitWorkDialog() {
  const { save, saving } = useSaveAction();
  const taskId = useUI((s) => s.submitWorkTaskId);
  const setSubmitWork = useUI((s) => s.setSubmitWork);
  const task = useAppStore((s) => s.tasks.find((t) => t.id === taskId));
  const submitTask = useAppStore((s) => s.submitTask);
  const [notes, setNotes] = useState("");
  const [links, setLinks] = useState("");
  const [files, setFiles] = useState<Attachment[]>([]);
  const [error, setError] = useState<string>();
  const { upload, uploading } = useUploads();
  const ref = useRef<HTMLInputElement>(null);
  const close = () => {
    setSubmitWork(undefined);
    setNotes("");
    setLinks("");
    setFiles([]);
    setError(undefined);
  };
  if (!task) return null;
  const version = task.submissions.length + 1;

  return (
    <Dialog open={!!taskId} onOpenChange={(o) => !o && !saving && close()}>
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>{version > 1 ? `Resubmit work (v${version})` : "Submit work for review"}</DialogTitle>
          <DialogDescription>{task.title}</DialogDescription>
        </DialogHeader>
        <DialogBody inert={saving} className="flex flex-col gap-4">
          <Field label="Completion notes" error={error} required>
            <Textarea
              autoFocus
              rows={4}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="What did you complete? Anything the reviewer should know?"
              aria-invalid={!!error}
            />
          </Field>
          <Field label="Work links" hint="One link per line (Drive, Figma, website…)">
            <Textarea rows={2} value={links} onChange={(e) => setLinks(e.target.value)} placeholder="https://" />
          </Field>
          <Field label="Images & documents">
            <div className="flex flex-wrap items-center gap-2">
              {files.map((f) => (
                <span key={f.id} className="inline-flex h-8 items-center gap-1.5 rounded-full bg-hover px-3 text-xs">
                  <Paperclip className="size-3.5" />
                  {f.name}
                  <button
                    onClick={() => setFiles((l) => l.filter((x) => x.id !== f.id))}
                    aria-label={`Remove ${f.name}`}
                  >
                    <X className="size-3" />
                  </button>
                </span>
              ))}
              <input
                ref={ref}
                hidden
                type="file"
                multiple
                onChange={async (e) => {
                  const atts = await upload(e.target.files);
                  setFiles((l) => [...l, ...atts]);
                  e.target.value = "";
                }}
              />
              <Button size="sm" variant="secondary" onClick={() => ref.current?.click()}>
                <Paperclip /> Attach files
              </Button>
            </div>
          </Field>
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={close} disabled={saving}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={saving || uploading}
            onClick={async () => {
              if (notes.trim().length < 3) return setError("Add a short completion note");
              const workLinks = links
                .split(/\n|,/)
                .map((l) => l.trim())
                .filter(Boolean);
              if (workLinks.some((l) => !URL.canParse(l) || !/^https?:\/\//.test(l)))
                return setError("Enter links beginning with https:// or http://");
              if (
                !(await save(() =>
                  submitTask(task.id, {
                    notes: notes.trim(),
                    links: workLinks,
                    attachments: files,
                  }),
                ))
              )
                return;
              toast.success("Submitted for review", { description: `${task.title} · v${version}` });
              close();
            }}
          >
            <Send /> {saving ? "Submitting…" : uploading ? "Uploading…" : "Submit for review"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function SubmissionView({ s }: { s: Submission }) {
  const users = useUsersMap();
  return (
    <div className="flex flex-col gap-2.5 rounded-[12px] border border-line bg-surface-2 p-3">
      <div className="flex items-center gap-2 text-xs text-fg-2">
        <Avatar user={users[s.submittedBy]} size={22} />
        <span className="font-medium text-fg">{users[s.submittedBy]?.name}</span>
        <span>· Version {s.version}</span>
        <span>· {fmtRelativeDateTime(s.submittedAt)}</span>
      </div>
      <p className="whitespace-pre-wrap text-[13px] leading-relaxed">{s.notes}</p>
      {s.links.length > 0 && (
        <div className="flex flex-col gap-1">
          {s.links.map((l) => (
            <a
              key={l}
              href={l}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-[13px] text-info hover:underline"
            >
              <Link2 className="size-3.5" /> {l} <ExternalLink className="size-3" />
            </a>
          ))}
        </div>
      )}
      <AttachmentChips items={s.attachments} large />
    </div>
  );
}

export function ReviewDialog() {
  const { save, saving } = useSaveAction();
  const taskId = useUI((s) => s.reviewTaskId);
  const setReviewTask = useUI((s) => s.setReviewTask);
  const openFollowUpForm = useUI((s) => s.openFollowUpForm);
  const me = useCurrentUser();
  const task = useAppStore((s) => s.tasks.find((t) => t.id === taskId));
  const approveTask = useAppStore((s) => s.approveTask);
  const requestRevision = useAppStore((s) => s.requestRevision);
  const [feedback, setFeedback] = useState("");
  const [due, setDue] = useState<string>();
  const [error, setError] = useState<string>();
  const close = () => {
    setReviewTask(undefined);
    setFeedback("");
    setDue(undefined);
    setError(undefined);
  };
  if (!task) return null;
  const latest = task.submissions.at(-1);
  const allowed = canReviewTask(me, task);

  return (
    <Dialog open={!!taskId} onOpenChange={(o) => !o && !saving && close()}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>Review submission</DialogTitle>
          <DialogDescription>{task.title}</DialogDescription>
        </DialogHeader>
        <DialogBody inert={saving} className="flex flex-col gap-4">
          {latest ? <SubmissionView s={latest} /> : <p className="text-sm text-fg-3">No submission yet.</p>}
          {task.submissions.length > 1 && (
            <details className="rounded-[12px] border border-line p-3 text-[13px]">
              <summary className="cursor-pointer font-medium text-fg-2">
                Previous versions ({task.submissions.length - 1})
              </summary>
              <div className="mt-3 flex flex-col gap-2">
                {task.submissions
                  .slice(0, -1)
                  .reverse()
                  .map((s) => (
                    <SubmissionView key={s.id} s={s} />
                  ))}
              </div>
            </details>
          )}
          <Field label="Feedback" error={error} hint="Required when requesting a revision">
            <Textarea
              rows={3}
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              placeholder="What's great, what needs to change…"
            />
          </Field>
          <Field label="Revision deadline (optional)">
            <DateTimeField value={due} onChange={setDue} />
          </Field>
          {!allowed && (
            <p className="rounded-lg bg-warning-soft p-3 text-[13px] text-warning">
              You are not an authorised reviewer for this task.
            </p>
          )}
        </DialogBody>
        <DialogFooter className="sm:justify-between">
          <Button
            variant="ghost"
            disabled={saving}
            onClick={() => {
              openFollowUpForm({
                initial: {
                  taskId: task.id,
                  title: `Review: ${task.title}`,
                  relatedUserId: task.assigneeIds[0],
                  workspaceId: task.workspaceId,
                },
              });
            }}
          >
            Schedule follow-up
          </Button>
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <Button
              variant="secondary"
              disabled={saving || !allowed || !latest || task.status !== "submitted"}
              onClick={async () => {
                if (feedback.trim().length < 3) return setError("Explain what needs to change");
                if (!(await save(() => requestRevision(task.id, feedback.trim(), due)))) return;
                toast.success("Revision requested");
                close();
              }}
            >
              <RotateCcw /> Request revision
            </Button>
            <Button
              variant="primary"
              disabled={saving || !allowed || !latest || task.status !== "submitted"}
              onClick={async () => {
                if (!(await save(() => approveTask(task.id, feedback.trim() || undefined)))) return;
                toast.success("Approved — task completed", { description: task.title });
                close();
              }}
            >
              <CheckCircle2 /> Approve
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
