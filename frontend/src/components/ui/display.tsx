import { AlertTriangle, type AppIcon } from "@/components/ui/icons";
import * as React from "react";
import { PASTEL_CLASS } from "@shared/constants";
import { cn, initials } from "@/lib/utils";
import type { PastelKey, User } from "@shared/types";

/* --------------------------------- Badge --------------------------------- */

export function Badge({
  className,
  children,
  icon: Icon,
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & { icon?: AppIcon }) {
  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 text-xs font-medium",
        className,
      )}
      {...props}
    >
      {Icon && <Icon className="size-3.5" aria-hidden />}
      {children}
    </span>
  );
}

/** Small category label on a pastel tint. */
export function PastelLabel({
  color,
  children,
  className,
}: {
  color: PastelKey;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        PASTEL_CLASS[color],
        "inline-flex h-6 items-center rounded-full bg-[color-mix(in_srgb,var(--pastel-fg)_12%,transparent)] px-2.5 text-xs font-medium text-[var(--pastel-fg)]",
        className,
      )}
    >
      {children}
    </span>
  );
}

/* --------------------------------- Avatar -------------------------------- */

export function Avatar({
  user,
  size = 32,
  className,
  ring,
}: {
  user?: Pick<User, "name" | "avatarColor"> | null;
  size?: number;
  className?: string;
  ring?: boolean;
}) {
  const color = user?.avatarColor ?? "grey";
  return (
    <span
      title={user?.name}
      className={cn(
        PASTEL_CLASS[color],
        "inline-flex shrink-0 select-none items-center justify-center rounded-full bg-[var(--pastel-bg)] font-semibold text-[var(--pastel-fg)]",
        ring && "ring-2 ring-surface",
        className,
      )}
      style={{ width: size, height: size, fontSize: Math.max(10, Math.round(size * 0.38)) }}
      aria-label={user?.name}
      role="img"
    >
      {user ? initials(user.name) : "?"}
    </span>
  );
}

export function AvatarGroup({
  users,
  max = 3,
  size = 26,
}: {
  users: (User | undefined)[];
  max?: number;
  size?: number;
}) {
  const list = users.filter(Boolean) as User[];
  const shown = list.slice(0, max);
  const extra = list.length - shown.length;
  return (
    <div className="flex items-center -space-x-2" aria-label={list.map((u) => u.name).join(", ")}>
      {shown.map((u) => (
        <Avatar key={u.id} user={u} size={size} ring />
      ))}
      {extra > 0 && (
        <span
          className="inline-flex items-center justify-center rounded-full bg-hover font-medium text-fg-2 ring-2 ring-surface"
          style={{ width: size, height: size, fontSize: 11 }}
        >
          +{extra}
        </span>
      )}
    </div>
  );
}

/* -------------------------------- Progress ------------------------------- */

/** Compact segmented "dots" progress, like the reference board. */
export function SegmentedProgress({
  value,
  segments = 10,
  className,
  showLabel = true,
  tone = "ink",
}: {
  value: number;
  segments?: number;
  className?: string;
  showLabel?: boolean;
  tone?: "ink" | "brand" | "success";
}) {
  const filled = Math.round((Math.max(0, Math.min(100, value)) / 100) * segments);
  const toneCls = tone === "brand" ? "bg-brand" : tone === "success" ? "bg-success" : "bg-ink";
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <div
        className="flex flex-1 items-center gap-[3px]"
        role="progressbar"
        aria-valuenow={value}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`${value}% complete`}
      >
        {Array.from({ length: segments }).map((_, i) => (
          <span
            key={i}
            className={cn(
              "h-[6px] flex-1 rounded-full transition-colors duration-200",
              i < filled ? toneCls : "bg-[color-mix(in_srgb,var(--fg)_12%,transparent)]",
            )}
          />
        ))}
      </div>
      {showLabel && <span className="w-9 text-right text-xs font-medium tabular-nums text-fg-2">{value}%</span>}
    </div>
  );
}

export function ProgressRing({
  value,
  size = 44,
  stroke = 5,
  className,
  label,
  color = "var(--brand)",
}: {
  value: number;
  size?: number;
  stroke?: number;
  className?: string;
  label?: React.ReactNode;
  color?: string;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(100, value));
  return (
    <div
      className={cn("relative inline-flex items-center justify-center", className)}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--border)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c - (v / 100) * c}
          style={{ transition: "stroke-dashoffset 300ms ease" }}
        />
      </svg>
      <span className="absolute text-[11px] font-semibold tabular-nums">{label ?? `${Math.round(v)}%`}</span>
    </div>
  );
}

/* ------------------------------ States & misc ---------------------------- */

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
  compact,
}: {
  icon: AppIcon;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center text-center",
        compact ? "gap-2 py-6" : "gap-3 py-12",
        className,
      )}
    >
      <span
        className={cn(
          "flex items-center justify-center rounded-2xl bg-hover text-fg-3",
          compact ? "size-10" : "size-12",
        )}
      >
        <Icon className={compact ? "size-5" : "size-6"} aria-hidden />
      </span>
      <div className="flex max-w-sm flex-col gap-1">
        <p className="text-[15px] font-medium text-fg">{title}</p>
        {description && <p className="text-[13px] text-fg-2">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function ErrorState({
  title = "Something went wrong",
  description,
  action,
}: {
  title?: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 py-12 text-center">
      <span className="flex size-12 items-center justify-center rounded-2xl bg-error-soft text-error">
        <AlertTriangle className="size-6" />
      </span>
      <p className="text-[15px] font-medium">{title}</p>
      {description && <p className="max-w-sm text-[13px] text-fg-2">{description}</p>}
      {action}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-xl bg-hover", className)} />;
}

export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-[16px] border border-line bg-surface shadow-card", className)} {...props} />;
}

export function CardHeader({
  title,
  icon: Icon,
  action,
  count,
  className,
  description,
}: {
  title: React.ReactNode;
  icon?: AppIcon;
  action?: React.ReactNode;
  count?: number;
  className?: string;
  description?: React.ReactNode;
}) {
  return (
    <div className={cn("flex items-center justify-between gap-3 px-4 pt-4 sm:px-5", className)}>
      <div className="flex min-w-0 items-center gap-2.5">
        {Icon && (
          <span className="flex size-8 shrink-0 items-center justify-center rounded-[10px] bg-hover text-fg-2">
            <Icon className="size-[18px]" aria-hidden />
          </span>
        )}
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-[15px] font-medium text-fg">
            <span className="truncate">{title}</span>
            {count !== undefined && (
              <span className="rounded-full bg-hover px-2 text-xs leading-5 text-fg-2">{count}</span>
            )}
          </h2>
          {description && <p className="truncate text-xs text-fg-3">{description}</p>}
        </div>
      </div>
      {action}
    </div>
  );
}

export function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded-md border border-line bg-surface-2 px-1 font-sans text-[11px] font-medium text-fg-3">
      {children}
    </kbd>
  );
}

export function Divider({ className }: { className?: string }) {
  return <div className={cn("h-px bg-line", className)} />;
}
