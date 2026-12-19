"use client";

import { Pause, Play, Plus, Square } from "@/components/ui/icons";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/display";
import { Input } from "@/components/ui/form";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/overlay";
import { useNow, useUsersMap } from "@/hooks/use-data";
import { fmtRelativeDateTime } from "@shared/dates";
import { canStartTimer } from "@shared/domain";
import { cn, formatDuration, formatMinutes } from "@/lib/utils";
import { useAppStore, useCurrentUser } from "@/stores/app-store";
import type { Task, TimeEntry } from "@shared/types";
import { useTaskActions } from "./use-task-actions";

export function entryMinutes(e: TimeEntry, now: Date): number {
  if (e.manualMinutes !== undefined) return e.manualMinutes;
  const end = e.endedAt ? new Date(e.endedAt) : now;
  return Math.max(0, (end.getTime() - new Date(e.startedAt).getTime()) / 60000);
}

export function TimeTracker({ task }: { task: Task }) {
  const me = useCurrentUser();
  const users = useUsersMap();
  const allEntries = useAppStore((s) => s.timeEntries);
  const entries = useMemo(
    () => allEntries.filter((e) => e.taskId === task.id).sort((a, b) => b.startedAt.localeCompare(a.startedAt)),
    [allEntries, task.id],
  );
  const running = entries.find((e) => !e.endedAt && e.userId === me.id);
  const now = useNow(running ? 1000 : 30_000);
  const pauseTimer = useAppStore((s) => s.pauseTimer);
  const stopTimer = useAppStore((s) => s.stopTimer);
  const addManualTime = useAppStore((s) => s.addManualTime);
  const { startTimer } = useTaskActions();
  const [manual, setManual] = useState({ minutes: "30", note: "" });
  const [manualOpen, setManualOpen] = useState(false);
  const isAssignee = task.assigneeIds.includes(me.id);
  const total = entries.reduce((sum, e) => sum + entryMinutes(e, now), 0);
  const lastMine = entries.find((e) => e.userId === me.id);
  const paused = !running && lastMine?.endReason === "pause";
  const over = task.estimateMinutes ? total > task.estimateMinutes : false;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3 rounded-[14px] border border-line bg-surface-2 p-3">
        <div className="min-w-0 flex-1">
          <p className={cn("text-2xl font-medium tabular-nums tracking-tight", running && "text-brand")}>
            {running ? formatDuration(now.getTime() - new Date(running.startedAt).getTime()) : formatMinutes(total)}
          </p>
          <p className="text-xs text-fg-3">
            {running ? "Running now · " : paused ? "Paused · " : ""}
            Tracked {formatMinutes(total)}
            {task.estimateMinutes ? (
              <span className={cn(over && "font-medium text-warning")}>
                {" "}
                of {formatMinutes(task.estimateMinutes)} estimated
              </span>
            ) : null}
          </p>
        </div>
        {isAssignee && (
          <div className="flex items-center gap-1.5">
            {running ? (
              <>
                <Button size="sm" variant="secondary" onClick={() => pauseTimer(task.id)}>
                  <Pause /> Pause
                </Button>
                <Button
                  size="sm"
                  variant="dark"
                  onClick={() => {
                    stopTimer(task.id);
                    toast.success("Timer stopped");
                  }}
                >
                  <Square /> Stop
                </Button>
              </>
            ) : canStartTimer(task) ? (
              <Button size="sm" variant="primary" onClick={() => startTimer(task)}>
                <Play /> {paused ? "Resume" : "Start"}
              </Button>
            ) : null}
            <Popover open={manualOpen} onOpenChange={setManualOpen}>
              <PopoverTrigger asChild>
                <Button size="sm" variant="ghost" aria-label="Add manual time">
                  <Plus /> Manual
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-64">
                <p className="mb-2 text-sm font-medium">Add manual time</p>
                <div className="flex flex-col gap-2">
                  <label className="text-xs text-fg-2">
                    Minutes
                    <Input
                      type="number"
                      min={1}
                      value={manual.minutes}
                      onChange={(e) => setManual((m) => ({ ...m, minutes: e.target.value }))}
                      className="mt-1 h-9"
                    />
                  </label>
                  <label className="text-xs text-fg-2">
                    Note (optional)
                    <Input
                      value={manual.note}
                      onChange={(e) => setManual((m) => ({ ...m, note: e.target.value }))}
                      className="mt-1 h-9"
                      placeholder="What did you work on?"
                    />
                  </label>
                  <Button
                    size="sm"
                    variant="dark"
                    onClick={() => {
                      // Ignore a second click that lands before the popover closes.
                      if (!manualOpen) return;
                      const mins = Number(manual.minutes);
                      if (!mins || mins < 1) return toast.error("Enter minutes greater than zero");
                      setManualOpen(false);
                      addManualTime(task.id, mins, manual.note || undefined);
                      setManual({ minutes: "30", note: "" });
                      toast.success(`Added ${formatMinutes(mins)}`);
                    }}
                  >
                    Add time
                  </Button>
                </div>
              </PopoverContent>
            </Popover>
          </div>
        )}
      </div>
      {entries.length > 0 && (
        <ul className="flex flex-col divide-y divide-line rounded-[12px] border border-line">
          {entries.slice(0, 6).map((e) => (
            <li key={e.id} className="flex items-center gap-2.5 px-3 py-2 text-[13px]">
              <Avatar user={users[e.userId]} size={22} />
              <span className="flex-1 truncate text-fg-2">
                {fmtRelativeDateTime(e.startedAt)}
                {e.manualMinutes !== undefined && (
                  <span className="ml-1.5 rounded bg-hover px-1.5 text-[11px]">manual</span>
                )}
                {e.note && <span className="text-fg-3"> · {e.note}</span>}
              </span>
              <span className={cn("tabular-nums", !e.endedAt && "font-medium text-brand")}>
                {!e.endedAt ? "running" : formatMinutes(entryMinutes(e, now))}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
