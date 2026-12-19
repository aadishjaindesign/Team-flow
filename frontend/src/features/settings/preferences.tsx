"use client";

import { Button } from "@/components/ui/button";
import { Checkbox, Segmented, Switch } from "@/components/ui/controls";
import { Avatar, Badge } from "@/components/ui/display";
import { Field, Input, Select } from "@/components/ui/form";
import { PushToggle } from "@/features/notifications/push-toggle";
import { playChime, showBrowserNotification } from "@/features/notifications/reminder-runner";
import { departmentName } from "@/features/tasks/indicators";
import { cn } from "@/lib/utils";
import { useAppStore, useCurrentUser, useUserSettings } from "@/stores/app-store";
import { PASTELS, PASTEL_CLASS, REMINDER_OPTIONS, ROLES } from "@shared/constants";
import { useState } from "react";
import { toast } from "sonner";

import type { NotificationCategory, ReminderOffset, TaskView, ThemePreference } from "@shared/types";

import { Row } from "./row";

export function ProfileSettings() {
  const me = useCurrentUser();
  const updateUser = useAppStore((s) => s.updateUser);

  return (
    <div className="grid gap-4 py-4 sm:grid-cols-2">
      <div className="flex items-center gap-3 sm:col-span-2">
        <Avatar user={me} size={56} />
        <div>
          <p className="font-medium">{me.name}</p>
          <p className="text-xs text-fg-3">
            {ROLES.find((r) => r.key === me.role)?.label} · {departmentName(me.departmentId)}
          </p>
        </div>
      </div>
      <Field label="Display name">
        <Input
          defaultValue={me.name}
          onBlur={(e) => e.target.value.trim() && updateUser(me.id, { name: e.target.value.trim() })}
        />
      </Field>
      <Field label="Job title">
        <Input defaultValue={me.title} onBlur={(e) => updateUser(me.id, { title: e.target.value })} />
      </Field>
      <Field label="Email" hint="Managed by your workspace owner.">
        <Input value={me.email} disabled />
      </Field>
      <Field label="Phone (optional)">
        <Input defaultValue={me.phone} onBlur={(e) => updateUser(me.id, { phone: e.target.value || undefined })} />
      </Field>
      <Field label="Avatar colour" className="sm:col-span-2">
        <div className="flex gap-2">
          {PASTELS.map((p) => (
            <button
              key={p.key}
              aria-label={p.label}
              onClick={() => updateUser(me.id, { avatarColor: p.key })}
              className={cn(
                PASTEL_CLASS[p.key],
                "size-8 rounded-full border-2 bg-[var(--pastel-bg)]",
                me.avatarColor === p.key ? "border-ink" : "border-transparent",
              )}
            />
          ))}
        </div>
      </Field>
    </div>
  );
}

export function NotificationsSettings() {
  const settings = useUserSettings();
  const updateSettings = useAppStore((s) => s.updateUserSettings);
  const [perm, setPerm] = useState<string>(
    typeof Notification !== "undefined" ? Notification.permission : "unsupported",
  );

  return (
    <div>
      <Row title="In-app notifications" description="Notification centre, bell and due-follow-up popups.">
        <Switch
          checked={settings.channels.inApp}
          onCheckedChange={(v) => updateSettings({ channels: { ...settings.channels, inApp: v } })}
        />
      </Row>
      <Row title="Notification sound" description="A short chime when something becomes due.">
        <div className="flex items-center gap-3">
          <Button size="sm" variant="ghost" onClick={playChime}>
            Preview
          </Button>
          <Switch checked={settings.sound} onCheckedChange={(v) => updateSettings({ sound: v })} />
        </div>
      </Row>
      <Row
        title="Desktop browser notifications"
        description={`Shown while TeamFlow is open in a background tab. Permission: ${perm}.`}
      >
        <div className="flex items-center gap-3">
          {perm !== "granted" && perm !== "unsupported" && (
            <Button
              size="sm"
              variant="secondary"
              onClick={async () => {
                const p = await Notification.requestPermission();
                setPerm(p);
                if (p === "granted") updateSettings({ browserNotifications: true });
              }}
            >
              Allow
            </Button>
          )}
          <Switch
            checked={settings.browserNotifications}
            disabled={perm !== "granted"}
            onCheckedChange={(v) => updateSettings({ browserNotifications: v })}
          />
        </div>
      </Row>
      <Row
        title="Web Push"
        description="Get alerts even when TeamFlow is closed. This device remembers your choice for this account."
      >
        <PushToggle onPermission={setPerm} />
      </Row>
      <Row
        title="Show message preview"
        description="Device alerts show who wrote and what, like a chat app. Turn off to show only “You have a new update” on the lock screen."
      >
        <Switch
          aria-label="Show message preview"
          checked={settings.pushPreview !== false}
          onCheckedChange={(v) => updateSettings({ pushPreview: v })}
        />
      </Row>
      <Row title="Email" description="Daily digest and escalations by email." badge={<BackendBadge />}>
        <Switch disabled checked={false} />
      </Row>
      <Row
        title="WhatsApp Business API"
        description="Reminders over WhatsApp (requires an approved business account)."
        badge={<BackendBadge />}
      >
        <Switch disabled checked={false} />
      </Row>
      <div className="border-b border-line py-4">
        <p className="mb-2 text-sm font-medium">Notification categories</p>
        <div className="flex flex-wrap gap-4">
          {(["tasks", "followups", "helpdesk", "approvals", "system"] as NotificationCategory[]).map((c) => (
            <label key={c} className="flex items-center gap-2 text-[13px] capitalize">
              <Checkbox
                checked={settings.categories[c]}
                onCheckedChange={(v) => updateSettings({ categories: { ...settings.categories, [c]: !!v } })}
              />
              {c === "followups" ? "Follow-ups" : c === "helpdesk" ? "Help desk" : c}
            </label>
          ))}
        </div>
      </div>
      <Row
        title="Test notification"
        description="Plays the sound, shows a toast and (if allowed) a browser notification."
      >
        <Button
          size="sm"
          variant="dark"
          onClick={() => {
            if (settings.sound) playChime();
            toast("Test notification", { description: "This is how TeamFlow alerts look." });
            if (settings.browserNotifications)
              showBrowserNotification("TeamFlow test", "Browser notifications are working.");
          }}
        >
          Send test
        </Button>
      </Row>
      <p className="py-4 text-xs text-fg-3">
        On iPhone, add TeamFlow to the Home Screen and enable Web Push from the installed app.
      </p>
    </div>
  );
}

export function RemindersSettings() {
  const settings = useUserSettings();
  const updateSettings = useAppStore((s) => s.updateUserSettings);

  return (
    <div>
      <Row title="Default reminder timing" description="Pre-selected when you create tasks and follow-ups.">
        <div className="w-56">
          <Select
            value={settings.defaultReminder}
            onChange={(e) => updateSettings({ defaultReminder: Number(e.target.value) as ReminderOffset })}
          >
            {REMINDER_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        </div>
      </Row>
      <Row title="Default task view (Team Tasks)">
        <Segmented
          size="sm"
          value={settings.teamTaskView}
          onChange={(v) => updateSettings({ teamTaskView: v as TaskView })}
          options={[
            { value: "kanban", label: "Board" },
            { value: "list", label: "List" },
            { value: "calendar", label: "Calendar" },
          ]}
        />
      </Row>
      <Row title="Default task view (My Tasks)">
        <Segmented
          size="sm"
          value={settings.myTaskView}
          onChange={(v) => updateSettings({ myTaskView: v as TaskView })}
          options={[
            { value: "list", label: "List" },
            { value: "kanban", label: "Board" },
            { value: "calendar", label: "Calendar" },
          ]}
        />
      </Row>
    </div>
  );
}

export function HoursSettings() {
  const settings = useUserSettings();
  const updateSettings = useAppStore((s) => s.updateUserSettings);

  return (
    <div>
      <Row title="Working hours" description="Used for scheduling suggestions.">
        <div className="flex items-center gap-2">
          <Input
            type="time"
            className="w-32"
            value={settings.workingHours.start}
            onChange={(e) => updateSettings({ workingHours: { ...settings.workingHours, start: e.target.value } })}
          />
          <span className="text-fg-3">to</span>
          <Input
            type="time"
            className="w-32"
            value={settings.workingHours.end}
            onChange={(e) => updateSettings({ workingHours: { ...settings.workingHours, end: e.target.value } })}
          />
        </div>
      </Row>
      <Row
        title="Quiet hours"
        description="Sounds and browser notifications are muted; in-app notifications still arrive."
      >
        <Switch
          checked={settings.quietHours.enabled}
          onCheckedChange={(v) => updateSettings({ quietHours: { ...settings.quietHours, enabled: v } })}
        />
      </Row>
      {settings.quietHours.enabled && (
        <Row title="Quiet from">
          <div className="flex items-center gap-2">
            <Input
              type="time"
              className="w-32"
              value={settings.quietHours.start}
              onChange={(e) => updateSettings({ quietHours: { ...settings.quietHours, start: e.target.value } })}
            />
            <span className="text-fg-3">to</span>
            <Input
              type="time"
              className="w-32"
              value={settings.quietHours.end}
              onChange={(e) => updateSettings({ quietHours: { ...settings.quietHours, end: e.target.value } })}
            />
          </div>
        </Row>
      )}
    </div>
  );
}

export function ThemeSettings() {
  const settings = useUserSettings();
  const updateSettings = useAppStore((s) => s.updateUserSettings);

  return (
    <Row title="Appearance" description="Light is the primary design. System follows your device.">
      <Segmented
        value={settings.theme}
        onChange={(v) => updateSettings({ theme: v as ThemePreference })}
        options={[
          { value: "light", label: "Light" },
          { value: "dark", label: "Dark" },
          { value: "system", label: "System" },
        ]}
      />
    </Row>
  );
}

export function DataSettings() {
  return (
    <div>
      <Row title="Storage" description="Your workspace is synced to the organisation server.">
        <Badge className="bg-success-soft text-success">MongoDB</Badge>
      </Row>
      <Row title="Export visible records" description="Download the records you can access as JSON.">
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            const raw = JSON.stringify(useAppStore.getState());
            const a = document.createElement("a");
            a.href = URL.createObjectURL(new Blob([raw], { type: "application/json" }));
            a.download = "teamflow-data.json";
            a.click();
          }}
        >
          Export JSON
        </Button>
      </Row>
    </div>
  );
}
const BackendBadge = () => <Badge className="h-5 bg-warning-soft text-[10px] text-warning">Not connected</Badge>;
