import { AlertCircle, ArrowDown, ArrowUp, ChevronsUp, Equal, Flame, Repeat } from "@/components/ui/icons";
import { Badge, PastelLabel } from "@/components/ui/display";
import { DEPARTMENTS } from "@shared/config/organization";
import { PRIORITY, TASK_STATUS } from "@shared/constants";
import { fmtRelativeDateTime, fmtTime, relativeDay } from "@shared/dates";
import { describeRecurrence, isTaskOverdue } from "@shared/domain";
import { cn } from "@/lib/utils";
import type { OrganizationSettings, PastelKey, Priority, Task, TaskStatus } from "@shared/types";

const PRIORITY_ICON = { urgent: Flame, high: ChevronsUp, medium: Equal, low: ArrowDown } as const;

export function PriorityBadge({
  priority,
  className,
  iconOnly,
}: {
  priority: Priority;
  className?: string;
  iconOnly?: boolean;
}) {
  const p = PRIORITY[priority];
  const Icon = PRIORITY_ICON[priority];
  if (iconOnly)
    return (
      <span
        className={cn("inline-flex size-6 items-center justify-center rounded-full", p.className, className)}
        title={`${p.label} priority`}
      >
        <Icon className="size-3.5" aria-label={`${p.label} priority`} />
      </span>
    );
  return (
    <Badge className={cn(p.className, className)} icon={Icon}>
      {p.label}
    </Badge>
  );
}

export function StatusBadge({ status, className }: { status: TaskStatus; className?: string }) {
  const s = TASK_STATUS[status];
  return (
    <Badge className={cn(s.tone, className)}>
      <span className={cn("size-1.5 rounded-full", s.dot)} aria-hidden />
      {s.label}
    </Badge>
  );
}

export function OverdueBadge({ className }: { className?: string }) {
  return (
    <Badge className={cn("bg-brand text-white", className)} icon={AlertCircle}>
      Overdue
    </Badge>
  );
}

export function RecurrenceBadge({ task }: { task: Pick<Task, "recurrence"> }) {
  if (!task.recurrence) return null;
  return (
    <Badge className="bg-hover text-fg-2" icon={Repeat}>
      {describeRecurrence(task.recurrence)}
    </Badge>
  );
}

/** Due date + exact time, red when overdue. */
export function DueLabel({
  task,
  now,
  className,
  long,
}: {
  task: Pick<Task, "dueAt" | "status">;
  now: Date;
  className?: string;
  long?: boolean;
}) {
  const overdue = isTaskOverdue(task, now);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-xs tabular-nums",
        overdue ? "font-medium text-brand" : "text-fg-2",
        className,
      )}
    >
      {long ? fmtRelativeDateTime(task.dueAt, now) : `${relativeDay(task.dueAt, now)} · ${fmtTime(task.dueAt)}`}
    </span>
  );
}

export function departmentName(id: string) {
  return DEPARTMENTS.find((d) => d.id === id)?.name ?? "General";
}

/** Card colour: explicit choice, otherwise a stable colour per department. */
export function taskColor(task: Pick<Task, "color" | "departmentId">, org: OrganizationSettings): PastelKey {
  return task.color ?? org.departmentColors[task.departmentId] ?? "grey";
}

export function CategoryLabel({
  task,
  org,
}: {
  task: Pick<Task, "departmentId" | "color">;
  org: OrganizationSettings;
}) {
  return <PastelLabel color={taskColor(task, org)}>{departmentName(task.departmentId)}</PastelLabel>;
}

export const PriorityArrow = ArrowUp;
