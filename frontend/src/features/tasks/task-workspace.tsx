"use client";

import { Archive, CalendarDays, Columns3, LayoutList, Search, Users2, Building2, X } from "@/components/ui/icons";
import { useMemo, useState } from "react";
import { Segmented } from "@/components/ui/controls";
import { Select } from "@/components/ui/form";
import { CalendarView } from "@/features/calendar/calendar-view";
import { useScopedUsers, useVisibleProjects } from "@/hooks/use-data";
import { DEPARTMENTS } from "@shared/config/organization";
import { PRIORITY, TASK_STATUS, TASK_STATUS_ORDER } from "@shared/constants";
import { isTaskOverdue } from "@shared/domain";
import { cn } from "@/lib/utils";
import { useAppStore, useUserSettings } from "@/stores/app-store";
import type { Priority, Task, TaskStatus, TaskView } from "@shared/types";
import { KanbanBoard } from "./kanban-board";
import { GroupedBoard, TaskList } from "./task-list";

export interface TaskFilters {
  q: string;
  assignee: string;
  department: string;
  priority: Priority | "";
  status: TaskStatus | "overdue" | "";
  project: string;
}

const EMPTY: TaskFilters = { q: "", assignee: "", department: "", priority: "", status: "", project: "" };

export function applyTaskFilters(tasks: Task[], f: TaskFilters, now: Date) {
  const q = f.q.trim().toLowerCase();
  return tasks.filter((t) => {
    if (q && !`${t.title} ${t.description ?? ""}`.toLowerCase().includes(q)) return false;
    if (f.assignee && !t.assigneeIds.includes(f.assignee)) return false;
    if (f.department && t.departmentId !== f.department) return false;
    if (f.priority && t.priority !== f.priority) return false;
    if (f.project && t.projectId !== f.project) return false;
    if (f.status === "overdue") return isTaskOverdue(t, now);
    if (f.status && t.status !== f.status) return false;
    return true;
  });
}

const VIEW_OPTIONS: { value: TaskView; label: string; icon: React.ReactNode }[] = [
  { value: "kanban", label: "Board", icon: <Columns3 /> },
  { value: "list", label: "List", icon: <LayoutList /> },
  { value: "calendar", label: "Calendar", icon: <CalendarDays /> },
  { value: "employee", label: "People", icon: <Users2 /> },
  { value: "department", label: "Departments", icon: <Building2 /> },
];

/**
 * Filterable task area with remembered view preference.
 * Used by Team Tasks, My Tasks and project boards.
 */
export function TaskWorkspace({
  tasks,
  now,
  viewKey,
  initialFilters,
  hideAssigneeFilter,
  allowedViews,
  emptyTitle,
  archived,
}: {
  tasks: Task[];
  /** Archived tasks the viewer may see (already permission-filtered). */
  archived?: Task[];
  now: Date;
  viewKey: "teamTaskView" | "myTaskView" | "local";
  initialFilters?: Partial<TaskFilters>;
  hideAssigneeFilter?: boolean;
  allowedViews?: TaskView[];
  emptyTitle?: string;
}) {
  const settings = useUserSettings();
  const updateSettings = useAppStore((s) => s.updateUserSettings);
  const [localView, setLocalView] = useState<TaskView>("kanban");
  const view = viewKey === "local" ? localView : settings[viewKey];
  const setView = (v: TaskView) => (viewKey === "local" ? setLocalView(v) : updateSettings({ [viewKey]: v }));
  const [filters, setFilters] = useState<TaskFilters>({ ...EMPTY, ...initialFilters });
  const [showArchived, setShowArchived] = useState(false);
  const users = useScopedUsers();
  const projects = useVisibleProjects();
  const source = showArchived && archived ? archived : tasks;
  const filtered = useMemo(() => applyTaskFilters(source, filters, now), [source, filters, now]);
  const active = Object.entries(filters).filter(([, v]) => v).length;
  const options = allowedViews ? VIEW_OPTIONS.filter((v) => allowedViews.includes(v.value)) : VIEW_OPTIONS;
  const set = (patch: Partial<TaskFilters>) => setFilters((f) => ({ ...f, ...patch }));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center">
        <Segmented
          value={options.some((o) => o.value === view) ? view : options[0]!.value}
          onChange={setView}
          options={options}
          ariaLabel="Task view"
        />
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative min-w-[180px] flex-1 sm:max-w-[260px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-3" />
            <input
              value={filters.q}
              onChange={(e) => set({ q: e.target.value })}
              placeholder="Filter tasks…"
              className="h-9 w-full rounded-[10px] border border-line bg-surface pl-9 pr-3 text-[13px] placeholder:text-fg-3 focus:border-brand focus:outline-none"
              aria-label="Filter tasks"
            />
          </div>
          {!hideAssigneeFilter && (
            <FilterSelect value={filters.assignee} onChange={(v) => set({ assignee: v })} label="Assignee">
              <option value="">All people</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </FilterSelect>
          )}
          <FilterSelect value={filters.department} onChange={(v) => set({ department: v })} label="Department">
            <option value="">All departments</option>
            {DEPARTMENTS.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </FilterSelect>
          <FilterSelect
            value={filters.priority}
            onChange={(v) => set({ priority: v as Priority | "" })}
            label="Priority"
          >
            <option value="">Any priority</option>
            {(Object.keys(PRIORITY) as Priority[]).map((p) => (
              <option key={p} value={p}>
                {PRIORITY[p].label}
              </option>
            ))}
          </FilterSelect>
          <FilterSelect
            value={filters.status}
            onChange={(v) => set({ status: v as TaskFilters["status"] })}
            label="Status"
          >
            <option value="">Any status</option>
            <option value="overdue">Overdue</option>
            {TASK_STATUS_ORDER.map((s) => (
              <option key={s} value={s}>
                {TASK_STATUS[s].label}
              </option>
            ))}
          </FilterSelect>
          {projects.length > 0 && (
            <FilterSelect value={filters.project} onChange={(v) => set({ project: v })} label="Project">
              <option value="">All projects</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </FilterSelect>
          )}
          {archived && (
            <button
              onClick={() => setShowArchived((v) => !v)}
              className={cn(
                "inline-flex h-9 items-center gap-1.5 rounded-[10px] border px-3 text-[13px] font-medium transition-colors",
                showArchived ? "border-ink bg-ink text-ink-fg" : "border-line bg-surface text-fg-2 hover:bg-hover",
              )}
              aria-pressed={showArchived}
            >
              <Archive className="size-4" /> Archived
            </button>
          )}
          {active > 0 && (
            <button
              onClick={() => setFilters(EMPTY)}
              className="inline-flex h-9 items-center gap-1 px-2 text-[13px] font-medium text-brand hover:underline"
            >
              <X className="size-3.5" /> Clear {active}
            </button>
          )}
        </div>
      </div>

      {view === "kanban" && <KanbanBoard tasks={filtered} now={now} />}
      {view === "list" && <TaskList tasks={filtered} now={now} emptyTitle={emptyTitle ?? "No tasks match"} />}
      {view === "calendar" && <CalendarView only="tasks" tasksOverride={filtered} />}
      {view === "employee" && <GroupedBoard tasks={filtered} now={now} by="employee" users={users} />}
      {view === "department" && <GroupedBoard tasks={filtered} now={now} by="department" users={users} />}
    </div>
  );
}

function FilterSelect({
  value,
  onChange,
  label,
  children,
}: {
  value: string;
  onChange: (v: string) => void;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="w-[150px]">
      <Select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={label}
        className={cn("h-9 text-[13px]", value && "border-ink font-medium")}
      >
        {children}
      </Select>
    </div>
  );
}
