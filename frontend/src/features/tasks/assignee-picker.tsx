"use client";

import { Check, ChevronDown, Search, UserPlus, X } from "@/components/ui/icons";
import { useMemo, useState } from "react";
import { Avatar } from "@/components/ui/display";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/overlay";
import { cn } from "@/lib/utils";
import type { User } from "@shared/types";
import { departmentName } from "./indicators";

export function AssigneePicker({
  users,
  value,
  onChange,
  multiple = true,
  invalid,
  placeholder = "Choose people",
  id,
}: {
  users: User[];
  value: string[];
  onChange: (ids: string[]) => void;
  multiple?: boolean;
  invalid?: boolean;
  placeholder?: string;
  id?: string;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const selected = value.map((v) => users.find((u) => u.id === v)).filter(Boolean) as User[];
  const list = useMemo(
    () => users.filter((u) => `${u.name} ${u.title}`.toLowerCase().includes(q.toLowerCase())),
    [users, q],
  );
  const toggle = (uid: string) => {
    if (!multiple) {
      onChange([uid]);
      setOpen(false);
      return;
    }
    onChange(value.includes(uid) ? value.filter((v) => v !== uid) : [...value, uid]);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          data-invalid={invalid || undefined}
          className="flex min-h-10 w-full flex-wrap items-center gap-1.5 rounded-[10px] border border-line bg-surface px-2 py-1.5 text-left text-sm transition-colors hover:border-line-strong data-[invalid=true]:border-error"
        >
          {selected.length === 0 && (
            <span className="flex items-center gap-2 px-1 text-fg-3">
              <UserPlus className="size-4" /> {placeholder}
            </span>
          )}
          {selected.map((u, i) => (
            <span
              key={u.id}
              className="inline-flex h-7 items-center gap-1.5 rounded-full bg-hover pl-0.5 pr-1 text-[13px]"
            >
              <Avatar user={u} size={24} />
              {u.name}
              {i === 0 && multiple && selected.length > 1 && (
                <span className="text-[10px] font-medium uppercase text-fg-3">owner</span>
              )}
              {multiple && (
                <span
                  role="button"
                  tabIndex={0}
                  aria-label={`Remove ${u.name}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    toggle(u.id);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.stopPropagation();
                      toggle(u.id);
                    }
                  }}
                  className="rounded-full p-0.5 text-fg-3 hover:bg-surface hover:text-fg"
                >
                  <X className="size-3" />
                </span>
              )}
            </span>
          ))}
          <ChevronDown className="ml-auto size-4 text-fg-3" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[300px] p-2">
        <div className="relative mb-2">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-fg-3" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search people"
            className="h-9 w-full rounded-lg border border-line bg-surface pl-8 pr-2 text-[13px] focus:border-brand focus:outline-none"
          />
        </div>
        <div className="scrollbar-thin max-h-64 overflow-y-auto">
          {list.length === 0 && (
            <p className="py-6 text-center text-[13px] text-fg-3">No one you can assign matches.</p>
          )}
          {list.map((u) => {
            const on = value.includes(u.id);
            return (
              <button
                type="button"
                key={u.id}
                onClick={() => toggle(u.id)}
                className={cn(
                  "flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left hover:bg-hover",
                  on && "bg-hover",
                )}
              >
                <Avatar user={u} size={30} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium">{u.name}</span>
                  <span className="block truncate text-xs text-fg-3">{departmentName(u.departmentId)}</span>
                </span>
                {on && <Check className="size-4 text-brand" />}
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
