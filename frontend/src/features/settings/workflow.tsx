"use client";

import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/controls";
import { Input, Select } from "@/components/ui/form";
import { SlidersHorizontal } from "@/components/ui/icons";
import { useAppStore } from "@/stores/app-store";
import { uid } from "@shared/actions/ids";
import { PRIORITY, QUERY_CATEGORIES } from "@shared/constants";
import { useState } from "react";

import type { EscalationRule, Priority, QueryCategory } from "@shared/types";

import { Row } from "./row";

export function TasksSettings() {
  const orgSettings = useAppStore((s) => s.orgSettings);
  const updateOrg = useAppStore((s) => s.updateOrgSettings);

  return (
    <div>
      <Row title="Default priority">
        <div className="w-44">
          <Select
            value={orgSettings.taskDefaults.priority}
            onChange={(e) =>
              updateOrg({ taskDefaults: { ...orgSettings.taskDefaults, priority: e.target.value as Priority } })
            }
          >
            {(Object.keys(PRIORITY) as Priority[]).map((p) => (
              <option key={p} value={p}>
                {PRIORITY[p].label}
              </option>
            ))}
          </Select>
        </div>
      </Row>
      <Row title="Default deadline time">
        <Input
          type="time"
          className="w-36"
          value={orgSettings.taskDefaults.dueHour}
          onChange={(e) => updateOrg({ taskDefaults: { ...orgSettings.taskDefaults, dueHour: e.target.value } })}
        />
      </Row>
      <Row title="Require approval by default">
        <Switch
          checked={orgSettings.taskDefaults.approvalRequired}
          onCheckedChange={(v) => updateOrg({ taskDefaults: { ...orgSettings.taskDefaults, approvalRequired: v } })}
        />
      </Row>
      <p className="py-3 text-xs text-fg-3">
        Default card colours per department are set under Organisation → Departments.
      </p>
    </div>
  );
}

export function HelpdeskSettings() {
  const orgSettings = useAppStore((s) => s.orgSettings);
  const updateOrg = useAppStore((s) => s.updateOrgSettings);
  const [newCategory, setNewCategory] = useState("");

  return (
    <div className="py-4">
      <p className="mb-3 text-xs text-fg-3">Categories employees can choose when asking the admin privately.</p>
      <div className="flex flex-wrap gap-2">
        {orgSettings.helpDeskCategories.map((c) => (
          <span key={c} className="inline-flex h-8 items-center gap-1.5 rounded-full bg-hover pl-3 pr-1.5 text-[13px]">
            {c}
            <button
              onClick={() => updateOrg({ helpDeskCategories: orgSettings.helpDeskCategories.filter((x) => x !== c) })}
              className="rounded-full px-1.5 text-fg-3 hover:bg-surface hover:text-error"
              disabled={orgSettings.helpDeskCategories.length === 1}
              aria-label={`Remove ${c}`}
            >
              ×
            </button>
          </span>
        ))}
      </div>
      <div className="mt-3 flex gap-2">
        <Input
          value={newCategory}
          onChange={(e) => setNewCategory(e.target.value)}
          placeholder="New category"
          className="max-w-xs"
        />
        <Button
          variant="secondary"
          onClick={() => {
            const c = newCategory.trim() as QueryCategory;
            if (!c || orgSettings.helpDeskCategories.includes(c)) return;
            updateOrg({ helpDeskCategories: [...orgSettings.helpDeskCategories, c] });
            setNewCategory("");
          }}
        >
          Add
        </Button>
        <Button variant="ghost" onClick={() => updateOrg({ helpDeskCategories: QUERY_CATEGORIES })}>
          Reset
        </Button>
      </div>
    </div>
  );
}

export function EscalationSettings() {
  const orgSettings = useAppStore((s) => s.orgSettings);
  const updateOrg = useAppStore((s) => s.updateOrgSettings);

  return <EscalationEditor rules={orgSettings.escalationRules} onChange={(r) => updateOrg({ escalationRules: r })} />;
}
function EscalationEditor({ rules, onChange }: { rules: EscalationRule[]; onChange: (r: EscalationRule[]) => void }) {
  const set = (id: string, patch: Partial<EscalationRule>) =>
    onChange(rules.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  return (
    <div className="py-4">
      <p className="mb-3 text-xs text-fg-3">When a task passes its deadline, these notifications are sent.</p>
      <div className="flex flex-col gap-2">
        {[...rules]
          .sort((a, b) => a.afterMinutes - b.afterMinutes)
          .map((r) => (
            <div key={r.id} className="flex flex-wrap items-center gap-2 rounded-[12px] border border-line p-3">
              <Switch checked={r.enabled} onCheckedChange={(v) => set(r.id, { enabled: v })} aria-label="Enabled" />
              <div className="w-44">
                <Select
                  value={r.afterMinutes}
                  onChange={(e) => set(r.id, { afterMinutes: Number(e.target.value) })}
                  className="h-9 text-[13px]"
                >
                  <option value={0}>At deadline</option>
                  <option value={15}>15 min overdue</option>
                  <option value={30}>30 min overdue</option>
                  <option value={60}>1 hour overdue</option>
                  <option value={240}>4 hours overdue</option>
                  <option value={1440}>1 day overdue</option>
                </Select>
              </div>
              <span className="text-[13px] text-fg-2">notify</span>
              <div className="w-44">
                <Select
                  value={r.notify}
                  onChange={(e) => set(r.id, { notify: e.target.value as EscalationRule["notify"] })}
                  className="h-9 text-[13px]"
                >
                  <option value="assignee">Employee</option>
                  <option value="manager">Department manager</option>
                  <option value="super_admin">Super Admin</option>
                </Select>
              </div>
              <div className="flex-1" />
              <Button size="sm" variant="ghost" onClick={() => onChange(rules.filter((x) => x.id !== r.id))}>
                Remove
              </Button>
            </div>
          ))}
      </div>
      <Button
        className="mt-3"
        size="sm"
        variant="secondary"
        onClick={() => onChange([...rules, { id: uid("esc"), afterMinutes: 30, notify: "manager", enabled: true }])}
      >
        <SlidersHorizontal /> Add rule
      </Button>
    </div>
  );
}
