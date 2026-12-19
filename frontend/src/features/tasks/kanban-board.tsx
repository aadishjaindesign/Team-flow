"use client";

import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { ChevronsLeftRight, ChevronsRightLeft, MoreHorizontal, Plus, ArrowDownWideNarrow } from "@/components/ui/icons";
import { useMemo, useState } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Tooltip,
} from "@/components/ui/overlay";
import { KANBAN_COLUMNS, PRIORITY } from "@shared/constants";
import { cn } from "@/lib/utils";
import { canUpdateTaskProgress, hasPermission } from "@shared/permissions";
import { useCurrentUser } from "@/stores/app-store";
import { useUI } from "@/stores/ui-store";
import type { Task } from "@shared/types";
import { TaskCard } from "./task-card";
import { useTaskActions } from "./use-task-actions";

type SortKey = "due" | "priority" | "updated";

function sortTasks(list: Task[], key: SortKey) {
  return [...list].sort((a, b) => {
    if (key === "priority")
      return PRIORITY[a.priority].rank - PRIORITY[b.priority].rank || a.dueAt.localeCompare(b.dueAt);
    if (key === "updated") return b.updatedAt.localeCompare(a.updatedAt);
    return a.dueAt.localeCompare(b.dueAt);
  });
}

function DraggableCard({ task, now, disabled }: { task: Task; now: Date; disabled: boolean }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: task.id, disabled });
  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      role={undefined}
      tabIndex={-1}
      className={cn("touch-manipulation select-none", isDragging && "opacity-35")}
    >
      <TaskCard task={task} now={now} />
    </div>
  );
}

function Column({
  column,
  tasks,
  now,
  canDrag,
}: {
  column: (typeof KANBAN_COLUMNS)[number];
  tasks: Task[];
  now: Date;
  canDrag: (t: Task) => boolean;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: column.id });
  const [collapsed, setCollapsed] = useState(false);
  const [sort, setSort] = useState<SortKey>("due");
  const me = useCurrentUser();
  const openTaskForm = useUI((s) => s.openTaskForm);
  const sorted = useMemo(() => sortTasks(tasks, sort), [tasks, sort]);
  const canCreate = hasPermission(me, "task.create") && (column.id === "todo" || column.id === "in_progress");

  if (collapsed)
    return (
      <div
        ref={setNodeRef}
        className={cn(
          "flex w-14 shrink-0 flex-col items-center gap-3 rounded-[20px] border border-line bg-[color-mix(in_srgb,var(--surface)_60%,transparent)] py-3",
          isOver && "border-brand bg-brand-soft/40",
        )}
      >
        <Tooltip content="Expand column" side="right">
          <button
            onClick={() => setCollapsed(false)}
            className="rounded-lg p-1.5 text-fg-3 hover:bg-hover"
            aria-label={`Expand ${column.label}`}
          >
            <ChevronsLeftRight className="size-4" />
          </button>
        </Tooltip>
        <span className="rounded-full bg-surface px-2 text-xs font-semibold leading-5 text-fg-2 shadow-card">
          {tasks.length}
        </span>
        <span className="text-sm font-medium text-fg [writing-mode:vertical-rl]">{column.label}</span>
      </div>
    );

  return (
    <section
      ref={setNodeRef}
      aria-label={`${column.label} column, ${tasks.length} tasks`}
      className={cn(
        // On wide screens the columns share the row, so the last one is not cut off.
        "flex max-h-full w-[300px] shrink-0 flex-col rounded-[20px] border border-line bg-[color-mix(in_srgb,var(--surface)_62%,transparent)] transition-colors duration-150 sm:w-[316px] xl:w-auto xl:min-w-[224px] xl:flex-1 xl:basis-0",
        isOver && "border-brand/60 bg-brand-soft/30",
      )}
    >
      <header className="flex items-center gap-2 px-3.5 pb-2 pt-3.5">
        <h2 className="text-[15px] font-medium text-fg">{column.label}</h2>
        <span className="rounded-full bg-surface px-2 text-xs font-semibold leading-5 text-fg-2 shadow-card tabular-nums">
          {tasks.length}
        </span>
        <div className="flex-1" />
        {canCreate && (
          <Tooltip content="Add task">
            <button
              onClick={() => openTaskForm({ initial: { status: column.dropStatus } })}
              className="flex size-7 items-center justify-center rounded-lg text-fg-3 hover:bg-surface hover:text-fg"
              aria-label={`Add task to ${column.label}`}
            >
              <Plus className="size-4" />
            </button>
          </Tooltip>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              className="flex size-7 items-center justify-center rounded-lg text-fg-3 hover:bg-surface hover:text-fg"
              aria-label={`${column.label} options`}
            >
              <MoreHorizontal className="size-4" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-52">
            <DropdownMenuLabel>
              <span className="inline-flex items-center gap-1.5">
                <ArrowDownWideNarrow className="size-3.5" /> Sort cards
              </span>
            </DropdownMenuLabel>
            <DropdownMenuRadioGroup value={sort} onValueChange={(v) => setSort(v as SortKey)}>
              <DropdownMenuRadioItem value="due">By deadline</DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="priority">By priority</DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="updated">Recently updated</DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => setCollapsed(true)}>
              <ChevronsRightLeft /> Collapse column
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </header>
      <div className="scrollbar-thin flex min-h-[120px] flex-1 flex-col gap-2.5 overflow-y-auto px-2.5 pb-3">
        {sorted.map((t) => (
          <DraggableCard key={t.id} task={t} now={now} disabled={!canDrag(t)} />
        ))}
        {sorted.length === 0 && (
          <div className="flex flex-1 items-center justify-center rounded-[14px] border border-dashed border-line-strong/70 py-8 text-[13px] text-fg-3">
            Drop tasks here
          </div>
        )}
      </div>
    </section>
  );
}

export function KanbanBoard({ tasks, now }: { tasks: Task[]; now: Date }) {
  const me = useCurrentUser();
  const { changeStatus } = useTaskActions();
  const [activeId, setActiveId] = useState<string | null>(null);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
    useSensor(KeyboardSensor, {
      keyboardCodes: { start: ["Space"], cancel: ["Escape"], end: ["Space", "Enter"] },
    }),
  );
  const byColumn = useMemo(() => {
    const map: Record<string, Task[]> = {};
    for (const c of KANBAN_COLUMNS) map[c.id] = tasks.filter((t) => c.statuses.includes(t.status));
    return map;
  }, [tasks]);
  const active = activeId ? tasks.find((t) => t.id === activeId) : undefined;

  const onDragStart = (e: DragStartEvent) => setActiveId(String(e.active.id));
  const onDragEnd = (e: DragEndEvent) => {
    setActiveId(null);
    if (!e.over) return;
    const task = tasks.find((t) => t.id === e.active.id);
    const column = KANBAN_COLUMNS.find((c) => c.id === e.over!.id);
    if (!task || !column || column.statuses.includes(task.status)) return;
    changeStatus(task, column.dropStatus);
  };

  return (
    <DndContext
      sensors={sensors}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragCancel={() => setActiveId(null)}
      accessibility={{
        screenReaderInstructions: {
          draggable:
            "To move a task, press space or enter, use arrow keys to choose a column, then press space or enter again. You can also use the task's actions menu to change status.",
        },
      }}
    >
      <div
        className={cn(
          "scrollbar-thin -mx-4 flex h-[calc(100dvh-270px)] min-h-[460px] gap-3 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:px-6 lg:-mx-8 lg:h-[calc(100dvh-250px)] lg:px-8",
          activeId && "select-none",
        )}
      >
        {KANBAN_COLUMNS.map((c) => (
          <Column
            key={c.id}
            column={c}
            tasks={byColumn[c.id] ?? []}
            now={now}
            canDrag={(t) => canUpdateTaskProgress(me, t)}
          />
        ))}
      </div>
      <DragOverlay dropAnimation={{ duration: 180, easing: "ease-out" }}>
        {active ? (
          <div className="w-[292px]">
            <TaskCard task={active} now={now} dragging />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
