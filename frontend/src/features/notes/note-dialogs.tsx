"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DateTimeField } from "@/components/ui/date-time";
import { Field, Input } from "@/components/ui/form";
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/overlay";
import { PASTELS, PASTEL_CLASS } from "@shared/constants";
import { fmtRelativeDateTime } from "@shared/dates";
import { cn } from "@/lib/utils";
import { useAppStore } from "@/stores/app-store";
import { useUI } from "@/stores/ui-store";
import type { PastelKey } from "@shared/types";

export function NoteFormDialog() {
  const state = useUI((s) => s.noteForm);
  const close = useUI((s) => s.closeNoteForm);
  return (
    <Dialog open={state.open} onOpenChange={(o) => !o && close()}>
      {state.open && <NoteInner />}
    </Dialog>
  );
}

function NoteInner() {
  const state = useUI((s) => s.noteForm);
  const close = useUI((s) => s.closeNoteForm);
  const editing = useAppStore((s) => (state.editId ? s.notes.find((n) => n.id === state.editId) : undefined));
  const createNote = useAppStore((s) => s.createNote);
  const updateNote = useAppStore((s) => s.updateNote);
  const [title, setTitle] = useState(editing?.title ?? state.initial?.title ?? "");
  const [body, setBody] = useState(editing?.body ?? state.initial?.body ?? "");
  const [color, setColor] = useState<PastelKey>(editing?.color ?? "yellow");
  const [reminderAt, setReminderAt] = useState<string | undefined>(editing?.reminderAt);
  const [error, setError] = useState<string>();

  const save = () => {
    if (!title.trim() && !body.trim()) return setError("Write something first");
    const t = title.trim() || body.trim().split("\n")[0]!.slice(0, 60);
    if (editing) updateNote(editing.id, { title: t, body, color, reminderAt });
    else createNote({ title: t, body, color, reminderAt });
    toast.success(editing ? "Note saved" : "Note added");
    close();
  };

  return (
    <DialogContent size="md" aria-describedby={undefined}>
      <DialogHeader>
        <DialogTitle>{editing ? "Edit note" : "Quick note"}</DialogTitle>
      </DialogHeader>
      <DialogBody className="flex flex-col gap-4">
        <div
          className={cn(
            PASTEL_CLASS[color],
            "flex flex-col gap-2 rounded-[16px] bg-[var(--pastel-bg)] p-4 transition-colors",
          )}
        >
          <input
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Title"
            className="bg-transparent text-[16px] font-medium outline-none placeholder:text-fg-3"
            aria-label="Note title"
          />
          <textarea
            value={body}
            onChange={(e) => {
              setBody(e.target.value);
              setError(undefined);
            }}
            rows={6}
            placeholder="Write a private note… only you can see it."
            className="resize-none bg-transparent text-sm leading-relaxed outline-none placeholder:text-fg-3"
            aria-label="Note text"
          />
        </div>
        {error && <p className="text-xs text-error">{error}</p>}
        <Field label="Colour">
          <div className="flex flex-wrap gap-2">
            {PASTELS.map((p) => (
              <button
                key={p.key}
                type="button"
                aria-label={p.label}
                aria-pressed={color === p.key}
                onClick={() => setColor(p.key)}
                className={cn(
                  PASTEL_CLASS[p.key],
                  "size-8 rounded-full border-2 bg-[var(--pastel-bg)]",
                  color === p.key ? "border-ink" : "border-transparent",
                )}
              />
            ))}
          </div>
        </Field>
        <Field
          label="Reminder (optional)"
          hint={reminderAt ? `You'll be reminded ${fmtRelativeDateTime(reminderAt)}` : undefined}
        >
          <div className="flex gap-2">
            <div className="flex-1">
              <DateTimeField value={reminderAt} onChange={setReminderAt} />
            </div>
            {reminderAt && (
              <Button variant="ghost" onClick={() => setReminderAt(undefined)}>
                Clear
              </Button>
            )}
          </div>
        </Field>
      </DialogBody>
      <DialogFooter>
        <Button variant="ghost" onClick={close}>
          Cancel
        </Button>
        <Button variant="primary" onClick={save}>
          Save note
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}

export function ReminderFormDialog() {
  const state = useUI((s) => s.reminderForm);
  const close = useUI((s) => s.closeReminderForm);
  const createReminder = useAppStore((s) => s.createReminder);
  const [title, setTitle] = useState("");
  const [at, setAt] = useState<string>();
  const [error, setError] = useState<string>();
  const reset = () => {
    setTitle("");
    setAt(undefined);
    setError(undefined);
    close();
  };
  return (
    <Dialog open={state.open} onOpenChange={(o) => !o && reset()}>
      <DialogContent size="sm" aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>Set personal reminder</DialogTitle>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-4">
          <Field label="Remind me to" required>
            <Input
              autoFocus
              value={title || state.initial?.title || ""}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Call the printing vendor"
            />
          </Field>
          <Field label="When" required error={error}>
            <DateTimeField value={at ?? state.initial?.at} onChange={setAt} />
          </Field>
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={reset}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={() => {
              const t = (title || state.initial?.title || "").trim();
              const when = at ?? state.initial?.at;
              if (!t) return setError("Add what to be reminded about");
              if (!when) return setError("Choose a date and time");
              if (new Date(when) <= new Date()) return setError("Choose a time in the future");
              createReminder({ title: t, at: when, noteId: state.initial?.noteId });
              toast.success("Reminder set", { description: `${t} · ${fmtRelativeDateTime(when)}` });
              reset();
            }}
          >
            Set reminder
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
