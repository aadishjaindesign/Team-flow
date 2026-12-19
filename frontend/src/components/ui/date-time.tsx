"use client";

import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { Bell, CalendarDays, ChevronLeft, ChevronRight, Clock, Plus, X } from "@/components/ui/icons";
import * as React from "react";
import { REMINDER_OPTIONS } from "@shared/constants";
import {
  dayKey,
  fmtDate,
  fmtRelativeDateTime,
  fmtWeekday,
  keyToNaive,
  labelForTimeKey,
  naiveToKey,
  shiftKey,
  timeKey,
  zonedToISO,
} from "@shared/dates";
import { cn } from "@/lib/utils";
import type { ReminderConfig, ReminderOffset } from "@shared/types";
import { Input } from "./form";
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from "./overlay";

const triggerCls =
  "flex h-10 w-full items-center gap-2 rounded-[10px] border border-line bg-surface px-3 text-left text-sm text-fg transition-colors hover:border-line-strong focus-visible:border-brand data-[invalid=true]:border-error [&_svg]:size-4 [&_svg]:text-fg-3";

/* ------------------------------ Mini calendar ----------------------------- */

export function MiniCalendar({ value, onSelect }: { value?: string; onSelect: (key: string) => void }) {
  const today = dayKey(new Date());
  const [month, setMonth] = React.useState(() => startOfMonth(keyToNaive(value ?? today)));
  const days = eachDayOfInterval({
    start: startOfWeek(startOfMonth(month), { weekStartsOn: 1 }),
    end: endOfWeek(endOfMonth(month), { weekStartsOn: 1 }),
  });
  return (
    <div className="w-[264px]">
      <div className="mb-2 flex items-center justify-between">
        <button
          type="button"
          className="rounded-lg p-1.5 text-fg-2 hover:bg-hover"
          onClick={() => setMonth((m) => addMonths(m, -1))}
          aria-label="Previous month"
        >
          <ChevronLeft className="size-4" />
        </button>
        <span className="text-sm font-medium">{format(month, "MMMM yyyy")}</span>
        <button
          type="button"
          className="rounded-lg p-1.5 text-fg-2 hover:bg-hover"
          onClick={() => setMonth((m) => addMonths(m, 1))}
          aria-label="Next month"
        >
          <ChevronRight className="size-4" />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-0.5 text-center">
        {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((d) => (
          <span key={d} className="py-1 text-[11px] font-medium text-fg-3">
            {d}
          </span>
        ))}
        {days.map((d) => {
          const key = naiveToKey(d);
          const selected = key === value;
          const isToday = key === today;
          return (
            <button
              type="button"
              key={key}
              onClick={() => onSelect(key)}
              className={cn(
                "flex h-8 items-center justify-center rounded-lg text-[13px] tabular-nums transition-colors",
                !isSameMonth(d, month) && "text-fg-3/60",
                selected ? "bg-ink font-medium text-ink-fg" : "hover:bg-hover",
                isToday && !selected && "font-semibold text-brand",
              )}
              aria-label={format(d, "d MMMM yyyy")}
              aria-pressed={selected}
            >
              {format(d, "d")}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function DatePicker({
  value,
  onChange,
  placeholder = "Pick a date",
  invalid,
  id,
}: {
  value?: string;
  onChange: (key: string) => void;
  placeholder?: string;
  invalid?: boolean;
  id?: string;
}) {
  const [open, setOpen] = React.useState(false);
  const today = dayKey(new Date());
  const label = value
    ? value === today
      ? "Today"
      : value === shiftKey(today, 1)
        ? "Tomorrow"
        : `${fmtWeekday(zonedToISO(value, "12:00"))}, ${fmtDate(zonedToISO(value, "12:00"))}`
    : placeholder;
  const pick = (k: string) => {
    onChange(k);
    setOpen(false);
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button id={id} type="button" className={triggerCls} data-invalid={invalid || undefined}>
          <CalendarDays />
          <span className={cn("truncate", !value && "text-fg-3")}>{label}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent>
        <div className="mb-3 flex gap-1.5">
          {[
            ["Today", today],
            ["Tomorrow", shiftKey(today, 1)],
            ["Next week", shiftKey(today, 7)],
          ].map(([l, k]) => (
            <button
              key={l}
              type="button"
              onClick={() => pick(k!)}
              className="rounded-full border border-line px-2.5 py-1 text-xs font-medium text-fg-2 hover:bg-hover hover:text-fg"
            >
              {l}
            </button>
          ))}
        </div>
        <MiniCalendar value={value} onSelect={pick} />
      </PopoverContent>
    </Popover>
  );
}

const SLOTS = Array.from({ length: (23 - 7) * 4 + 1 }, (_, i) => {
  const mins = 7 * 60 + i * 15;
  return `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
});

export function TimePicker({
  value,
  onChange,
  invalid,
  id,
}: {
  value?: string;
  onChange: (hhmm: string) => void;
  invalid?: boolean;
  id?: string;
}) {
  const [open, setOpen] = React.useState(false);
  const listRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => {
      const target = value ?? "10:00";
      const el =
        listRef.current?.querySelector<HTMLElement>(`[data-slot="${target.slice(0, 4)}"]`) ??
        listRef.current?.querySelector<HTMLElement>(`[data-slot="${target}"]`);
      el?.scrollIntoView({ block: "center" });
    }, 10);
    return () => clearTimeout(t);
  }, [open, value]);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button id={id} type="button" className={triggerCls} data-invalid={invalid || undefined}>
          <Clock />
          <span className={cn(!value && "text-fg-3")}>{value ? labelForTimeKey(value) : "Time"}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[220px] p-2">
        <label className="mb-2 flex items-center gap-2 px-1 text-xs text-fg-2">
          Exact time
          <Input
            type="time"
            value={value ?? ""}
            onChange={(e) => e.target.value && onChange(e.target.value)}
            className="h-8 flex-1 px-2 text-[13px]"
            aria-label="Exact time"
          />
        </label>
        <div ref={listRef} className="scrollbar-thin max-h-56 overflow-y-auto pr-1">
          {SLOTS.map((s) => (
            <PopoverClose asChild key={s}>
              <button
                type="button"
                data-slot={s.slice(0, 4)}
                onClick={() => onChange(s)}
                className={cn(
                  "flex w-full items-center rounded-lg px-2.5 py-1.5 text-left text-[13px] tabular-nums hover:bg-hover",
                  s === value && "bg-ink text-ink-fg hover:bg-ink",
                )}
              >
                {labelForTimeKey(s)}
              </button>
            </PopoverClose>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** Combined date + exact time, value is a UTC ISO string interpreted in the org timezone. */
export function DateTimeField({
  value,
  onChange,
  invalid,
  idPrefix,
}: {
  value?: string;
  onChange: (iso: string) => void;
  invalid?: boolean;
  idPrefix?: string;
}) {
  const d = value ? dayKey(value) : undefined;
  const t = value ? timeKey(value) : undefined;
  return (
    <div className="grid grid-cols-[1.4fr_1fr] gap-2">
      <DatePicker
        id={idPrefix ? `${idPrefix}-date` : undefined}
        value={d}
        invalid={invalid}
        onChange={(k) => onChange(zonedToISO(k, t ?? "18:00"))}
      />
      <TimePicker
        id={idPrefix ? `${idPrefix}-time` : undefined}
        value={t}
        invalid={invalid}
        onChange={(hm) => onChange(zonedToISO(d ?? dayKey(new Date()), hm))}
      />
    </div>
  );
}

/* ------------------------------ Reminder picker --------------------------- */

export function ReminderSelector({
  value,
  onChange,
}: {
  value: ReminderConfig;
  onChange: (v: ReminderConfig) => void;
}) {
  const [custom, setCustom] = React.useState<string | undefined>();
  const toggle = (o: ReminderOffset) =>
    onChange({
      ...value,
      offsets: value.offsets.includes(o)
        ? value.offsets.filter((x) => x !== o)
        : [...value.offsets, o].sort((a, b) => a - b),
    });
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-1.5">
        {REMINDER_OPTIONS.map((o) => {
          const on = value.offsets.includes(o.value);
          return (
            <button
              type="button"
              key={o.value}
              onClick={() => toggle(o.value)}
              aria-pressed={on}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors",
                on ? "border-ink bg-ink text-ink-fg" : "border-line text-fg-2 hover:bg-hover",
              )}
            >
              {on && <Bell className="size-3.5" />}
              {o.label}
            </button>
          );
        })}
      </div>
      {value.customAt.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {value.customAt.map((c) => (
            <span key={c} className="inline-flex h-7 items-center gap-1 rounded-full bg-hover pl-3 pr-1 text-xs">
              {fmtRelativeDateTime(c)}
              <button
                type="button"
                className="rounded-full p-1 hover:bg-surface"
                aria-label="Remove custom reminder"
                onClick={() => onChange({ ...value, customAt: value.customAt.filter((x) => x !== c) })}
              >
                <X className="size-3" />
              </button>
            </span>
          ))}
        </div>
      )}
      <div className="flex items-center gap-2">
        <div className="flex-1">
          <DateTimeField value={custom} onChange={setCustom} />
        </div>
        <button
          type="button"
          disabled={!custom}
          onClick={() => {
            if (custom && !value.customAt.includes(custom))
              onChange({ ...value, customAt: [...value.customAt, custom] });
            setCustom(undefined);
          }}
          className="inline-flex h-10 items-center gap-1 rounded-[10px] border border-line px-3 text-[13px] font-medium text-fg-2 hover:bg-hover disabled:opacity-40"
        >
          <Plus className="size-4" /> Custom
        </button>
      </div>
    </div>
  );
}
