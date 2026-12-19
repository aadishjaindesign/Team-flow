"use client";

import {
  AlarmClock,
  Archive,
  ArchiveRestore,
  Bell,
  ListPlus,
  MoreHorizontal,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Search,
  StickyNote,
  Timer,
  Trash2,
} from "@/components/ui/icons";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { PageContainer, PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Checkbox, Segmented } from "@/components/ui/controls";
import { Card, EmptyState } from "@/components/ui/display";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/overlay";
import { useMyNotes, useMyReminders, useNow } from "@/hooks/use-data";
import { PASTEL_CLASS } from "@shared/constants";
import { fmtRelativeDateTime, timeAgo } from "@shared/dates";
import { cn } from "@/lib/utils";
import { hasPermission } from "@shared/permissions";
import { useAppStore, useCurrentUser } from "@/stores/app-store";
import { useUI } from "@/stores/ui-store";
import type { Note } from "@shared/types";

type Tab = "notes" | "reminders" | "archived";

export default function NotesPage() {
  const params = useSearchParams();
  const now = useNow(30_000);
  const notes = useMyNotes();
  const reminders = useMyReminders();
  const { openNoteForm, openReminderForm } = useUI.getState();
  const toggleReminder = useAppStore((s) => s.toggleReminderDone);
  const deleteReminder = useAppStore((s) => s.deleteReminder);
  const [tab, setTab] = useState<Tab>((params.get("tab") as Tab) || "notes");
  const [q, setQ] = useState("");

  useEffect(() => {
    const focus = params.get("focus");
    if (focus) openNoteForm({ editId: focus });
  }, [params, openNoteForm]);

  const term = q.toLowerCase();
  const visible = notes
    .filter((n) => (tab === "archived" ? n.archived : !n.archived))
    .filter((n) => !term || `${n.title} ${n.body}`.toLowerCase().includes(term))
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt));
  const pinned = visible.filter((n) => n.pinned && tab === "notes");
  const others = visible.filter((n) => !(n.pinned && tab === "notes"));

  return (
    <PageContainer>
      <PageHeader
        title="Quick Notes"
        description="Private to you. Convert any note into a task or follow-up."
        actions={
          <>
            <Button variant="secondary" onClick={() => openReminderForm()}>
              <AlarmClock /> Reminder
            </Button>
            <Button variant="primary" onClick={() => openNoteForm()}>
              <Plus /> New note
            </Button>
          </>
        }
      />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: "notes", label: "Notes", count: notes.filter((n) => !n.archived).length },
            { value: "reminders", label: "Reminders", count: reminders.filter((r) => !r.done).length },
            { value: "archived", label: "Archived", count: notes.filter((n) => n.archived).length },
          ]}
        />
        {tab !== "reminders" && (
          <div className="relative sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-3" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search notes"
              className="h-9 w-full rounded-[10px] border border-line bg-surface pl-9 pr-3 text-[13px] focus:border-brand focus:outline-none"
              aria-label="Search notes"
            />
          </div>
        )}
      </div>

      {tab === "reminders" ? (
        <Card className="divide-y divide-line">
          {reminders.length === 0 && (
            <EmptyState
              icon={Bell}
              title="No reminders"
              description="Set a personal reminder for anything you don't want to forget."
            />
          )}
          {[...reminders]
            .sort((a, b) => Number(a.done) - Number(b.done) || a.at.localeCompare(b.at))
            .map((r) => {
              const past = !r.done && new Date(r.at) < now;
              return (
                <div key={r.id} className="flex items-center gap-3 px-4 py-3">
                  <Checkbox
                    checked={r.done}
                    onCheckedChange={() => toggleReminder(r.id)}
                    aria-label={`Done: ${r.title}`}
                  />
                  <div className="min-w-0 flex-1">
                    <p className={cn("text-sm font-medium", r.done && "text-fg-3 line-through")}>{r.title}</p>
                    <p className={cn("text-xs", past ? "font-medium text-brand" : "text-fg-3")}>
                      {fmtRelativeDateTime(r.at, now)}
                      {past && " · missed"}
                    </p>
                  </div>
                  <button
                    onClick={() => deleteReminder(r.id)}
                    className="rounded-lg p-1.5 text-fg-3 hover:bg-hover hover:text-error"
                    aria-label="Delete reminder"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
              );
            })}
        </Card>
      ) : visible.length === 0 ? (
        <Card>
          <EmptyState
            icon={StickyNote}
            title={tab === "archived" ? "No archived notes" : "No notes yet"}
            action={
              tab === "notes" && (
                <Button variant="soft" onClick={() => openNoteForm()}>
                  Write a note
                </Button>
              )
            }
          />
        </Card>
      ) : (
        <div className="flex flex-col gap-6">
          {pinned.length > 0 && (
            <section>
              <h2 className="mb-2 px-1 text-[13px] font-medium text-fg-2">Pinned</h2>
              <NoteGrid notes={pinned} now={now} />
            </section>
          )}
          {others.length > 0 && (
            <section>
              {pinned.length > 0 && <h2 className="mb-2 px-1 text-[13px] font-medium text-fg-2">Others</h2>}
              <NoteGrid notes={others} now={now} />
            </section>
          )}
        </div>
      )}
    </PageContainer>
  );
}

function NoteGrid({ notes, now }: { notes: Note[]; now: Date }) {
  return (
    <div className="columns-1 gap-3 sm:columns-2 lg:columns-3 2xl:columns-4">
      {notes.map((n) => (
        <NoteCard key={n.id} n={n} now={now} />
      ))}
    </div>
  );
}

function NoteCard({ n, now }: { n: Note; now: Date }) {
  const me = useCurrentUser();
  const update = useAppStore((s) => s.updateNote);
  const del = useAppStore((s) => s.deleteNote);
  const ui = useUI.getState;
  return (
    <div
      className={cn(PASTEL_CLASS[n.color], "group mb-3 break-inside-avoid rounded-[16px] bg-[var(--pastel-bg)] p-4")}
    >
      <div className="flex items-start gap-2">
        <button onClick={() => ui().openNoteForm({ editId: n.id })} className="min-w-0 flex-1 text-left">
          <p className="text-[15px] font-medium">{n.title}</p>
        </button>
        {n.pinned && <Pin className="mt-1 size-3.5 text-[var(--pastel-fg)]" aria-label="Pinned" />}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              className="rounded-lg p-1 text-fg-2 opacity-70 hover:bg-[color-mix(in_srgb,var(--fg)_8%,transparent)] group-hover:opacity-100"
              aria-label="Note actions"
            >
              <MoreHorizontal className="size-4" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-52">
            <DropdownMenuItem onSelect={() => ui().openNoteForm({ editId: n.id })}>
              <Pencil /> Edit
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => update(n.id, { pinned: !n.pinned })}>
              {n.pinned ? <PinOff /> : <Pin />} {n.pinned ? "Unpin" : "Pin"}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => ui().openNoteForm({ editId: n.id })}>
              <Bell /> {n.reminderAt ? "Change reminder" : "Add reminder"}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            {hasPermission(me, "task.create") && (
              <DropdownMenuItem
                onSelect={() =>
                  ui().openTaskForm({
                    title: "Convert note to task",
                    initial: {
                      title: n.title,
                      description: n.body,
                      assigneeIds: me.role === "employee" ? [me.id] : [],
                    },
                  })
                }
              >
                <ListPlus /> Convert to task
              </DropdownMenuItem>
            )}
            <DropdownMenuItem
              onSelect={() => ui().openFollowUpForm({ initial: { title: n.title, description: n.body } })}
            >
              <Timer /> Convert to follow-up
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={() => {
                update(n.id, { archived: !n.archived, pinned: false });
                toast.success(n.archived ? "Note restored" : "Note archived");
              }}
            >
              {n.archived ? <ArchiveRestore /> : <Archive />} {n.archived ? "Restore" : "Archive"}
            </DropdownMenuItem>
            <DropdownMenuItem
              destructive
              onSelect={() =>
                ui().askConfirm({
                  title: "Delete this note?",
                  description: "This can't be undone.",
                  tone: "danger",
                  confirmLabel: "Delete",
                  onConfirm: () => del(n.id),
                })
              }
            >
              <Trash2 /> Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <button onClick={() => ui().openNoteForm({ editId: n.id })} className="mt-1.5 block w-full text-left">
        <p className="whitespace-pre-line text-[13px] leading-relaxed text-fg-2">{n.body}</p>
      </button>
      <div className="mt-3 flex items-center gap-2 text-[11px] text-fg-3">
        {n.reminderAt && (
          <span className="inline-flex items-center gap-1 rounded-full bg-surface/60 px-2 py-0.5 font-medium text-[var(--pastel-fg)]">
            <Bell className="size-3" /> {fmtRelativeDateTime(n.reminderAt, now)}
          </span>
        )}
        <span>Edited {timeAgo(n.updatedAt, now)}</span>
      </div>
    </div>
  );
}
