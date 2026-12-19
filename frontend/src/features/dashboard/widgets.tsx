"use client";

import { ArrowUpRight, Pin, Plus, StickyNote, Timer, type AppIcon } from "@/components/ui/icons";
import { PanelLink as Link } from "@/lib/panel-navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Card, CardHeader, EmptyState } from "@/components/ui/display";
import { FollowUpCard } from "@/features/follow-ups/follow-up-card";
import { useMyNotes } from "@/hooks/use-data";
import { PASTEL_CLASS } from "@shared/constants";
import { dayKey } from "@shared/dates";
import { followUpBucket, followUpDueAt } from "@shared/domain";
import { cn } from "@/lib/utils";
import { useAppStore } from "@/stores/app-store";
import { useUI } from "@/stores/ui-store";
import type { FollowUp } from "@shared/types";

export function MetricCard({
  label,
  value,
  href,
  icon: Icon,
  tone = "neutral",
  hint,
}: {
  label: string;
  value: number;
  href: string;
  icon: AppIcon;
  tone?: "neutral" | "brand" | "warning" | "info" | "violet";
  hint?: string;
}) {
  const tones = {
    neutral: "bg-hover text-fg-2",
    brand: "bg-brand-soft text-brand",
    warning: "bg-warning-soft text-warning",
    info: "bg-info-soft text-info",
    violet: "bg-[#f1ebfe] text-[#6d28d9] dark:bg-[#7c3aed]/20 dark:text-[#c4b5fd]",
  };
  return (
    <Link
      href={href}
      className="group flex flex-col justify-between gap-3 rounded-[16px] border border-line bg-surface p-4 shadow-card transition-[box-shadow,transform] duration-150 hover:-translate-y-px hover:shadow-[0_8px_24px_-12px_rgba(24,24,27,0.18)]"
    >
      <div className="flex items-center justify-between">
        <span className={cn("flex size-9 items-center justify-center rounded-[10px]", tones[tone])}>
          <Icon className="size-[18px]" aria-hidden />
        </span>
        <ArrowUpRight className="size-4 text-fg-3 opacity-0 transition-opacity group-hover:opacity-100" />
      </div>
      <div>
        <p
          className={cn(
            "text-metric font-medium tabular-nums tracking-tight",
            tone === "brand" && value > 0 && "text-brand",
          )}
        >
          {value}
        </p>
        <p className="text-[13px] text-fg-2">{label}</p>
        {hint && <p className="mt-0.5 text-xs text-fg-3">{hint}</p>}
      </div>
    </Link>
  );
}

/** Chronological follow-ups for today, with missed ones kept visible until resolved. */
export function FollowUpTimeline({
  followUps,
  now,
  title = "Today's follow-ups",
  limit,
}: {
  followUps: FollowUp[];
  now: Date;
  title?: string;
  limit?: number;
}) {
  const openFollowUpForm = useUI((s) => s.openFollowUpForm);
  const items = useMemo(() => {
    const today = dayKey(now);
    return followUps
      .filter((f) => {
        const b = followUpBucket(f, now);
        if (b === "cancelled") return false;
        if (b === "overdue") return true;
        return dayKey(followUpDueAt(f)) === today;
      })
      .sort((a, b) => followUpDueAt(a).localeCompare(followUpDueAt(b)));
  }, [followUps, now]);
  const shown = limit ? items.slice(0, limit) : items;
  const nowISO = now.toISOString();
  const nowIndex = shown.findIndex((f) => followUpDueAt(f) > nowISO && f.status === "pending");

  return (
    <Card className="flex flex-col">
      <CardHeader
        title={title}
        icon={Timer}
        count={items.filter((f) => f.status === "pending").length}
        action={
          <div className="flex items-center gap-1">
            <button
              onClick={() => openFollowUpForm()}
              className="flex size-8 items-center justify-center rounded-lg text-fg-2 hover:bg-hover"
              aria-label="Add follow-up"
            >
              <Plus className="size-4" />
            </button>
            <Link
              href="/follow-ups"
              className="rounded-lg px-2 py-1 text-xs font-medium text-fg-2 hover:bg-hover hover:text-fg"
            >
              View all
            </Link>
          </div>
        }
      />
      <div className="px-4 pb-4 pt-3 sm:px-5">
        {shown.length === 0 ? (
          <EmptyState
            compact
            icon={Timer}
            title="No follow-ups today"
            description="Schedule a time-based check-in to stay on top of work."
          />
        ) : (
          <ol className="relative flex flex-col gap-2.5 before:absolute before:bottom-3 before:left-[5px] before:top-3 before:w-px before:bg-line">
            {shown.map((f, i) => (
              <li key={f.id} className="relative pl-6">
                {i === nowIndex && (
                  <div className="-ml-6 mb-2.5 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-brand">
                    <span className="relative z-10 size-[11px] rounded-full border-2 border-surface bg-brand" />
                    Now
                    <span className="h-px flex-1 bg-brand/30" />
                  </div>
                )}
                <span
                  className={cn(
                    "absolute left-0 top-5 z-10 size-[11px] rounded-full border-2 border-surface",
                    f.status === "done"
                      ? "bg-success"
                      : followUpBucket(f, now) === "overdue"
                        ? "bg-brand"
                        : "bg-line-strong",
                  )}
                />
                <FollowUpCard f={f} now={now} compact />
              </li>
            ))}
          </ol>
        )}
      </div>
    </Card>
  );
}

export function QuickNotesWidget() {
  const notes = useMyNotes().filter((n) => !n.archived);
  const createNote = useAppStore((s) => s.createNote);
  const openNoteForm = useUI((s) => s.openNoteForm);
  const [text, setText] = useState("");
  const sorted = [...notes]
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 4);
  return (
    <Card>
      <CardHeader
        title="Quick notes"
        icon={StickyNote}
        action={
          <Link
            href="/notes"
            className="rounded-lg px-2 py-1 text-xs font-medium text-fg-2 hover:bg-hover hover:text-fg"
          >
            All notes
          </Link>
        }
      />
      <div className="flex flex-col gap-2 p-4 sm:px-5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!text.trim()) return;
            createNote({ title: text.trim().slice(0, 60), body: text.trim() });
            setText("");
            toast.success("Note saved");
          }}
        >
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Jot something down and press Enter…"
            className="h-10 w-full rounded-[10px] border border-dashed border-line-strong bg-transparent px-3 text-[13px] placeholder:text-fg-3 focus:border-brand focus:outline-none"
            aria-label="New quick note"
          />
        </form>
        <div className="grid grid-cols-2 gap-2">
          {sorted.map((n) => (
            <button
              key={n.id}
              onClick={() => openNoteForm({ editId: n.id })}
              className={cn(
                PASTEL_CLASS[n.color],
                "relative min-h-[88px] rounded-[12px] bg-[var(--pastel-bg)] p-3 text-left transition-[filter] hover:brightness-[0.98]",
              )}
            >
              {n.pinned && <Pin className="absolute right-2 top-2 size-3.5 text-[var(--pastel-fg)]" />}
              <p className="line-clamp-1 pr-4 text-[13px] font-medium">{n.title}</p>
              <p className="mt-1 line-clamp-3 whitespace-pre-line text-xs text-fg-2">{n.body}</p>
            </button>
          ))}
        </div>
      </div>
    </Card>
  );
}
