import { addDays, format as fnsFormat, parse } from "date-fns";
import { DEFAULT_ORG_SETTINGS } from "./config/defaults";
import type { OrganizationSettings } from "./types";

// Store UTC timestamps and render them in the organization's timezone.
function dateConfig(org: OrganizationSettings) {
  return { timeZone: org.timezone, hour12: org.timeFormat === "12h", dateFormat: org.dateFormat };
}

let config = dateConfig(DEFAULT_ORG_SETTINGS);
export function setDateConfig(org: OrganizationSettings) {
  const next = dateConfig(org);
  if (next.timeZone === config.timeZone && next.hour12 === config.hour12 && next.dateFormat === config.dateFormat)
    return;
  config = next;
  fmtCache.clear();
}

const fmtCache = new Map<string, Intl.DateTimeFormat>();
function fmt(opts: Intl.DateTimeFormatOptions) {
  const key = JSON.stringify(opts) + config.timeZone;
  let f = fmtCache.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat("en-IN", { timeZone: config.timeZone, ...opts });
    fmtCache.set(key, f);
  }
  return f;
}

function partsOf(d: Date) {
  const parts = fmt({
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(d);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return { y: get("year"), m: get("month"), d: get("day"), h: get("hour") % 24, mi: get("minute"), s: get("second") };
}

const toDate = (v: string | Date | number) => (v instanceof Date ? v : new Date(v));

/** YYYY-MM-DD for the given instant, in the organisation timezone. */
export function dayKey(v: string | Date | number): string {
  const p = partsOf(toDate(v));
  return `${p.y}-${String(p.m).padStart(2, "0")}-${String(p.d).padStart(2, "0")}`;
}

/** HH:mm (24h) for the given instant, in the organisation timezone. */
export function timeKey(v: string | Date | number): string {
  const p = partsOf(toDate(v));
  return `${String(p.h).padStart(2, "0")}:${String(p.mi).padStart(2, "0")}`;
}

/** Converts a wall-clock date + time in the organisation timezone to a UTC ISO string. */
export function zonedToISO(dateKeyStr: string, time = "00:00"): string {
  const [y, m, d] = dateKeyStr.split("-").map(Number);
  const [h, mi] = time.split(":").map(Number);
  const guess = Date.UTC(y!, m! - 1, d!, h!, mi!);
  const p = partsOf(new Date(guess));
  const asIfUtc = Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s);
  const offset = asIfUtc - guess;
  return new Date(guess - offset).toISOString();
}

/** A "naive" local Date for calendar-grid arithmetic from a day key. */
export function keyToNaive(key: string): Date {
  return parse(key, "yyyy-MM-dd", new Date());
}
export function naiveToKey(d: Date): string {
  return fnsFormat(d, "yyyy-MM-dd");
}
export function shiftKey(key: string, days: number): string {
  return naiveToKey(addDays(keyToNaive(key), days));
}

export function fmtTime(v: string | Date | number): string {
  return fmt({ hour: "numeric", minute: "2-digit", hour12: config.hour12 })
    .format(toDate(v))
    .replace("am", "AM")
    .replace("pm", "PM");
}

export function fmtDate(v: string | Date | number, style: "short" | "medium" | "long" = "medium"): string {
  const d = toDate(v);
  if (style === "short") return fmt({ day: "numeric", month: "short" }).format(d);
  if (style === "long") return fmt({ weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(d);
  if (config.dateFormat === "dd/MM/yyyy") return fmt({ day: "2-digit", month: "2-digit", year: "numeric" }).format(d);
  if (config.dateFormat === "MM/dd/yyyy") {
    const p = partsOf(d);
    return `${String(p.m).padStart(2, "0")}/${String(p.d).padStart(2, "0")}/${p.y}`;
  }
  return fmt({ day: "numeric", month: "short", year: "numeric" }).format(d);
}

export function fmtWeekday(v: string | Date | number, style: "short" | "long" = "short") {
  return fmt({ weekday: style }).format(toDate(v));
}

/** "Today", "Tomorrow", "Yesterday" or "Mon, 14 Dec". */
export function relativeDay(v: string | Date | number, now: Date = new Date()): string {
  const k = dayKey(v);
  const today = dayKey(now);
  if (k === today) return "Today";
  if (k === shiftKey(today, 1)) return "Tomorrow";
  if (k === shiftKey(today, -1)) return "Yesterday";
  return `${fmtWeekday(v)}, ${fmtDate(v, "short")}`;
}

export function fmtRelativeDateTime(v: string | Date | number, now: Date = new Date()) {
  return `${relativeDay(v, now)}, ${fmtTime(v)}`;
}

export function fmtDateTime(v: string | Date | number) {
  return `${fmtDate(v)}, ${fmtTime(v)}`;
}

/** Short "time ago" label. */
export function timeAgo(v: string | Date | number, now: Date = new Date()): string {
  const diff = now.getTime() - toDate(v).getTime();
  const abs = Math.abs(diff);
  const future = diff < 0;
  const m = Math.round(abs / 60000);
  let label: string;
  if (m < 1) return "just now";
  if (m < 60) label = `${m}m`;
  else if (m < 60 * 24) label = `${Math.round(m / 60)}h`;
  else label = `${Math.round(m / 1440)}d`;
  return future ? `in ${label}` : `${label} ago`;
}

export function isSameDay(a: string | Date, b: string | Date) {
  return dayKey(a) === dayKey(b);
}

export function greeting(now: Date = new Date()): string {
  const h = partsOf(now).h;
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

/** 12h label for an "HH:mm" key. */
export function labelForTimeKey(key: string): string {
  const [h, m] = key.split(":").map(Number);
  if (!config.hour12) return key;
  const period = h! >= 12 ? "PM" : "AM";
  const hh = h! % 12 === 0 ? 12 : h! % 12;
  return `${hh}:${String(m).padStart(2, "0")} ${period}`;
}

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

/** True when "HH:mm" now falls inside a quiet-hours window (handles overnight windows). */
export function inQuietHours(nowHHmm: string, start: string, end: string): boolean {
  if (start === end) return false;
  return start < end ? nowHHmm >= start && nowHHmm < end : nowHHmm >= start || nowHHmm < end;
}
