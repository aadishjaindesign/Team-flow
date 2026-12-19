"use client";

import { AttachmentChips } from "@/components/shared/attachment-chips";

import {
  Check,
  CheckCheck,
  HelpCircle,
  Lock,
  Paperclip,
  Send,
  ShieldAlert,
  StickyNote,
  X,
} from "@/components/ui/icons";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Avatar } from "@/components/ui/display";
import { Button } from "@/components/ui/button";
import { useUsersMap } from "@/hooks/use-data";
import { fmtRelativeDateTime } from "@shared/dates";
import { cn } from "@/lib/utils";
import { useUploads } from "@/hooks/use-uploads";
import { useAppStore, useCurrentUser, useSaveAction } from "@/stores/app-store";
import type { Attachment, PrivateAdminNote, Query, QueryMessage } from "@shared/types";

type ThreadItem = { kind: "message"; at: string; m: QueryMessage } | { kind: "note"; at: string; n: PrivateAdminNote };

/**
 * Conversation thread. `notes` must only be passed for the Super Admin —
 * employees and delegates never receive admin notes.
 */
export function QueryThread({
  query,
  notes = [],
  viewerIsAdmin,
}: {
  query: Query;
  notes?: PrivateAdminNote[];
  viewerIsAdmin: boolean;
}) {
  const users = useUsersMap();
  const me = useCurrentUser();
  const unread = viewerIsAdmin ? query.unreadForAdmin : query.unreadForEmployee;
  const end = useRef<HTMLDivElement>(null);
  const latest = query.messages.at(-1)?.id;
  useEffect(() => {
    function showLatest() {
      if (document.hidden) return;
      if (latest) end.current?.scrollIntoView({ block: "nearest" });
      const store = useAppStore.getState();
      const current = store.queries.find((q) => q.id === query.id);
      if (current && (viewerIsAdmin ? current.unreadForAdmin : current.unreadForEmployee))
        store.markQueryRead(query.id);
    }
    showLatest();
    document.addEventListener("visibilitychange", showLatest);
    return () => document.removeEventListener("visibilitychange", showLatest);
  }, [query.id, unread, latest, viewerIsAdmin]);
  // Read receipt for the admin: the employee opened the thread after the latest reply.
  const lastReplyId = viewerIsAdmin
    ? [...query.messages].reverse().find((m) => m.authorId !== query.employeeId && m.kind !== "system")?.id
    : undefined;
  const items = useMemo<ThreadItem[]>(() => {
    const list: ThreadItem[] = [
      ...query.messages.map((m) => ({ kind: "message" as const, at: m.createdAt, m })),
      ...(viewerIsAdmin ? notes.map((n) => ({ kind: "note" as const, at: n.createdAt, n })) : []),
    ];
    return list.sort((a, b) => a.at.localeCompare(b.at));
  }, [query.messages, notes, viewerIsAdmin]);

  return (
    <div className="flex flex-col gap-3">
      {/* Original submission */}
      <div className="flex gap-2.5">
        <Avatar user={users[query.employeeId]} size={32} />
        <div className="min-w-0 flex-1">
          <p className="text-xs text-fg-3">
            <span className="font-medium text-fg">{users[query.employeeId]?.name}</span> submitted ·{" "}
            {fmtRelativeDateTime(query.createdAt)}
          </p>
          <div className="mt-1 rounded-[14px] rounded-tl-[4px] border border-line bg-surface-2 px-3.5 py-2.5">
            <p className="whitespace-pre-wrap wrap-anywhere text-sm leading-relaxed">{query.description}</p>
            <AttachmentChips items={query.attachments} />
          </div>
        </div>
      </div>

      {items.map((it) => {
        if (it.kind === "note") {
          return (
            <div
              key={it.n.id}
              className="ml-10 rounded-[14px] border border-dashed border-ink/40 bg-[repeating-linear-gradient(135deg,transparent,transparent_8px,color-mix(in_srgb,var(--fg)_3%,transparent)_8px,color-mix(in_srgb,var(--fg)_3%,transparent)_16px)] px-3.5 py-2.5"
            >
              <p className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-fg">
                <Lock className="size-3" /> Private admin note · not visible to the employee
              </p>
              <p className="whitespace-pre-wrap wrap-anywhere text-sm">{it.n.body}</p>
              <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] text-fg-3">
                  {users[it.n.authorId]?.name} · {fmtRelativeDateTime(it.n.createdAt)}
                </p>
                {query.status !== "archived" && <SendNoteAsReply query={query} note={it.n} />}
              </div>
            </div>
          );
        }
        const m = it.m;
        if (m.kind === "system")
          return (
            <p key={m.id} className="mx-auto rounded-full bg-hover px-3 py-1 text-center text-xs text-fg-2">
              {m.body} · {fmtRelativeDateTime(m.createdAt)}
            </p>
          );
        const mine = m.authorId === me.id;
        const fromAdmin = users[m.authorId]?.role === "super_admin";
        return (
          <div key={m.id} className={cn("flex gap-2.5", mine && "flex-row-reverse")}>
            <Avatar user={users[m.authorId]} size={32} />
            <div className={cn("flex min-w-0 max-w-[85%] flex-col", mine && "items-end")}>
              <p className="text-xs text-fg-3">
                <span className="font-medium text-fg">{mine ? "You" : users[m.authorId]?.name}</span>
                {fromAdmin && !mine && " · Super Admin"} · {fmtRelativeDateTime(m.createdAt)}
              </p>
              <div
                className={cn(
                  "mt-1 rounded-[14px] px-3.5 py-2.5",
                  mine ? "rounded-tr-[4px] bg-ink text-ink-fg" : "rounded-tl-[4px] border border-line bg-surface",
                )}
              >
                {m.kind === "info_request" && (
                  <p
                    className={cn(
                      "mb-1 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide",
                      mine ? "text-ink-fg/80" : "text-warning",
                    )}
                  >
                    <HelpCircle className="size-3" /> More information requested
                  </p>
                )}
                <p className="whitespace-pre-wrap wrap-anywhere text-sm leading-relaxed">{m.body}</p>
                <AttachmentChips items={m.attachments} />
              </div>
              {m.id === lastReplyId && (
                <p className="mt-1 flex items-center gap-1 text-[11px] text-fg-3" aria-live="polite">
                  {query.unreadForEmployee ? (
                    <>
                      <Check className="size-3" /> Delivered
                    </>
                  ) : (
                    <>
                      <CheckCheck className="size-3 text-info" /> Seen by {users[query.employeeId]?.name.split(" ")[0]}
                    </>
                  )}
                </p>
              )}
            </div>
          </div>
        );
      })}
      <div ref={end} aria-hidden />
    </div>
  );
}

/** A note written for the employee by mistake can be sent as a reply in one step. */
function SendNoteAsReply({ query, note }: { query: Query; note: PrivateAdminNote }) {
  const users = useUsersMap();
  const reply = useAppStore((s) => s.replyToQuery);
  const remove = useAppStore((s) => s.deleteAdminNote);
  const { save, saving } = useSaveAction();
  const name = users[query.employeeId]?.name;
  return (
    <button
      disabled={saving}
      onClick={async () => {
        const sent = await save(() => {
          reply(query.id, note.body);
          remove(note.id);
        });
        if (sent) toast.success(`Note sent to ${name} as a reply`);
      }}
      className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-brand hover:bg-brand-soft disabled:opacity-50"
    >
      <Send className="size-3" /> {saving ? "Sending…" : `Send to ${name?.split(" ")[0] ?? "employee"}`}
    </button>
  );
}

/**
 * Composer with explicit audience. For the Super Admin it has two modes —
 * reply to employee vs private note — styled very differently to prevent
 * accidental disclosure.
 */
export function QueryComposer({ query, isAdmin }: { query: Query; isAdmin: boolean }) {
  const users = useUsersMap();
  const reply = useAppStore((s) => s.replyToQuery);
  const addNote = useAppStore((s) => s.addAdminNote);
  const [mode, setMode] = useState<"reply" | "note">("reply");
  const [infoRequest, setInfoRequest] = useState(false);
  const [message, setMessage] = useState("");
  const [privateNote, setPrivateNote] = useState("");
  const { save, saving } = useSaveAction();
  const [files, setFiles] = useState<Attachment[]>([]);
  const { upload, uploading } = useUploads();
  const ref = useRef<HTMLInputElement>(null);
  const employee = users[query.employeeId];
  const note = isAdmin && mode === "note";
  const text = note ? privateNote : message;
  const setText = note ? setPrivateNote : setMessage;
  const disabled = query.status === "archived" || saving;

  const send = async () => {
    if (disabled || uploading || !text.trim()) return;
    if (note) {
      if (!(await save(() => addNote({ queryId: query.id, body: text })))) return;
      toast.success("Private note saved", { description: "No message was sent to the employee." });
      setMode("reply");
    } else {
      if (!(await save(() => reply(query.id, text, files, isAdmin && infoRequest ? "info_request" : "message"))))
        return;
      setFiles([]);
      setInfoRequest(false);
      toast.success(isAdmin ? `Reply sent to ${employee?.name}` : "Sent to the Super Admin");
    }
    setText("");
  };

  return (
    <div
      className={cn(
        "rounded-[16px] border p-2 transition-colors",
        note ? "border-dashed border-ink/50 bg-surface-2" : "border-line bg-surface",
      )}
    >
      {isAdmin && (
        <div className="mb-2 flex gap-1 rounded-[11px] bg-hover p-1" role="tablist" aria-label="Composer mode">
          <button
            role="tab"
            disabled={saving || uploading}
            aria-selected={mode === "reply"}
            onClick={() => setMode("reply")}
            className={cn(
              "flex flex-1 items-center justify-center gap-1.5 rounded-[8px] py-1.5 text-[13px] font-medium",
              mode === "reply" ? "bg-surface shadow-card" : "text-fg-2",
            )}
          >
            <Send className="size-3.5" /> Reply to employee
          </button>
          <button
            role="tab"
            disabled={saving || uploading}
            aria-selected={mode === "note"}
            onClick={() => setMode("note")}
            className={cn(
              "flex flex-1 items-center justify-center gap-1.5 rounded-[8px] py-1.5 text-[13px] font-medium",
              mode === "note" ? "bg-ink text-ink-fg" : "text-fg-2",
            )}
          >
            <StickyNote className="size-3.5" /> Private admin note
          </button>
        </div>
      )}
      <p className={cn("mb-1.5 flex items-center gap-1.5 px-1.5 text-xs font-medium", note ? "text-fg" : "text-fg-2")}>
        {note ? (
          <>
            <Lock className="size-3.5" /> Only you can see this note. Choose Reply to employee to send a message.
          </>
        ) : isAdmin ? (
          <>
            <ShieldAlert className="size-3.5 text-brand" /> {employee?.name} will see this reply and receive an alert.
          </>
        ) : (
          <>
            <Lock className="size-3.5 text-success" /> Visible to: you and the Super Admin only
          </>
        )}
      </p>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        disabled={disabled}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            if (!e.repeat) void send();
          }
        }}
        rows={3}
        placeholder={
          query.status === "archived"
            ? "This query is archived."
            : note
              ? "Write a confidential note for yourself…"
              : isAdmin
                ? `Reply to ${employee?.name}…`
                : "Reply or add more details…"
        }
        className="w-full resize-none bg-transparent px-1.5 py-1 text-sm leading-relaxed outline-none placeholder:text-fg-3"
        aria-label={note ? "Private admin note" : "Reply"}
      />
      {!note && files.length > 0 && (
        <div className="flex flex-wrap gap-1.5 px-1.5 pb-1">
          {files.map((f) => (
            <span key={f.id} className="inline-flex h-7 items-center gap-1 rounded-full bg-hover px-2.5 text-xs">
              <Paperclip className="size-3" /> {f.name}
              <button
                disabled={saving}
                onClick={() => setFiles((l) => l.filter((x) => x.id !== f.id))}
                aria-label={`Remove ${f.name}`}
              >
                <X className="size-3" />
              </button>
            </span>
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2 px-1">
        {!note && (
          <>
            <input
              ref={ref}
              type="file"
              hidden
              multiple
              onChange={async (e) => {
                const atts = await upload(e.target.files);
                setFiles((l) => [...l, ...atts]);
                e.target.value = "";
              }}
            />
            <button
              onClick={() => ref.current?.click()}
              className="rounded-lg p-1.5 text-fg-3 hover:bg-hover hover:text-fg"
              aria-label="Attach files"
              disabled={disabled}
            >
              <Paperclip className="size-[18px]" />
            </button>
          </>
        )}
        {isAdmin && !note && (
          <label className="flex cursor-pointer items-center gap-1.5 text-xs text-fg-2">
            <input
              type="checkbox"
              disabled={saving}
              checked={infoRequest}
              onChange={(e) => setInfoRequest(e.target.checked)}
              className="accent-[var(--brand)]"
            />
            Request more information
          </label>
        )}
        {uploading && <span className="text-xs text-fg-3">Uploading…</span>}
        <div className="flex-1" />
        <Button
          size="sm"
          variant={note ? "dark" : "primary"}
          onClick={send}
          disabled={!text.trim() || disabled || uploading}
        >
          {saving ? (
            note ? (
              "Saving…"
            ) : (
              "Sending…"
            )
          ) : note ? (
            <>
              <Lock /> Save private note
            </>
          ) : (
            <>
              <Send /> {isAdmin ? `Send to ${employee?.name}` : "Send"}
            </>
          )}
        </Button>
      </div>
    </div>
  );
}
