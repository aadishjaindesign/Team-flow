"use client";

import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/controls";
import { Field, Input, Select } from "@/components/ui/form";
import { cn } from "@/lib/utils";
import { useAppStore, useCurrentUser } from "@/stores/app-store";
import { DEPARTMENTS, WORKSPACES } from "@shared/config/organization";
import { PASTELS, PASTEL_CLASS, ROLES } from "@shared/constants";
import { usePanelRouter } from "@/lib/panel-navigation";
import { useRef } from "react";
import { toast } from "sonner";

import { DATE_FORMATS, type PastelKey } from "@shared/types";
import { format } from "date-fns";

import { Row } from "./row";

export function OrganizationSettings() {
  const me = useCurrentUser();
  const orgSettings = useAppStore((s) => s.orgSettings);
  const updateOrg = useAppStore((s) => s.updateOrgSettings);

  return (
    <div className="grid gap-4 py-4 sm:grid-cols-2">
      <Field label="Organisation name">
        <Input
          defaultValue={orgSettings.organization.name}
          onBlur={(e) => updateOrg({ organization: { ...orgSettings.organization, name: e.target.value } })}
        />
      </Field>
      <Field label="Super Admin">
        <Input value={me.name} disabled />
      </Field>
    </div>
  );
}

export function WorkspacesSettings() {
  return (
    <div className="py-2">
      {WORKSPACES.map((w) => (
        <Row
          key={w.id}
          title={w.name}
          description={`${DEPARTMENTS.filter((d) => d.workspaceIds.includes(w.id)).length} departments`}
        >
          <span
            className={cn(
              PASTEL_CLASS[w.color],
              "rounded-full bg-[var(--pastel-bg)] px-3 py-1 text-xs font-medium text-[var(--pastel-fg)]",
            )}
          >
            {w.shortName}
          </span>
        </Row>
      ))}
      <p className="py-3 text-xs text-fg-3">Workspaces are configured for your organisation.</p>
    </div>
  );
}

export function DepartmentsSettings() {
  const orgSettings = useAppStore((s) => s.orgSettings);
  const updateOrg = useAppStore((s) => s.updateOrgSettings);

  return (
    <div className="py-2">
      {DEPARTMENTS.map((d) => (
        <Row
          key={d.id}
          title={d.name}
          description={d.workspaceIds.map((w) => WORKSPACES.find((x) => x.id === w)?.name).join(" · ")}
        >
          <PastelPicker
            value={orgSettings.departmentColors[d.id] ?? d.color}
            onChange={(c) => updateOrg({ departmentColors: { ...orgSettings.departmentColors, [d.id]: c } })}
          />
        </Row>
      ))}
    </div>
  );
}

export function RolesSettings() {
  const router = usePanelRouter();

  return (
    <div className="py-2">
      {ROLES.map((r) => (
        <div key={r.key} className="border-b border-line py-4 last:border-0">
          <p className="text-sm font-medium">{r.label}</p>
          <p className="text-xs text-fg-3">{r.description}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {r.permissions.map((p) => (
              <span key={p} className="rounded-full bg-hover px-2 text-[11px] leading-5 text-fg-2">
                {p}
              </span>
            ))}
          </div>
        </div>
      ))}
      <p className="py-3 text-xs text-fg-3">
        Grant individual access by email in{" "}
        <button className="font-medium text-brand" onClick={() => router.push("/team")}>
          Team Members
        </button>
        . Open a member’s menu and select Edit &amp; access.
      </p>
    </div>
  );
}

const timezones = Intl.supportedValuesOf("timeZone");
export function TimezoneSettings() {
  const orgSettings = useAppStore((s) => s.orgSettings);
  const updateOrg = useAppStore((s) => s.updateOrgSettings);

  return (
    <div>
      <Row title="Timezone" description="All times are shown in this timezone.">
        <div className="w-56">
          <Select value={orgSettings.timezone} onChange={(e) => updateOrg({ timezone: e.target.value })}>
            {Array.from(new Set([orgSettings.timezone, ...timezones])).map((z) => (
              <option key={z}>{z}</option>
            ))}
          </Select>
        </div>
      </Row>
      <Row title="Time format">
        <Segmented
          size="sm"
          value={orgSettings.timeFormat}
          onChange={(v) => updateOrg({ timeFormat: v })}
          options={[
            { value: "12h", label: "12-hour" },
            { value: "24h", label: "24-hour" },
          ]}
        />
      </Row>
      <Row title="Date format">
        <div className="w-56">
          <Select
            value={orgSettings.dateFormat}
            onChange={(e) => updateOrg({ dateFormat: e.target.value as typeof orgSettings.dateFormat })}
          >
            {DATE_FORMATS.map((pattern) => (
              <option key={pattern} value={pattern}>
                {format(new Date(), pattern)} ({pattern})
              </option>
            ))}
          </Select>
        </div>
      </Row>
    </div>
  );
}

export function BrandingSettings() {
  const orgSettings = useAppStore((s) => s.orgSettings);
  const updateOrg = useAppStore((s) => s.updateOrgSettings);
  const logoRef = useRef<HTMLInputElement>(null);

  return (
    <div>
      <Row title="Organisation logo" description="Shown in the sidebar.">
        <div className="flex items-center gap-2">
          <input
            ref={logoRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              if (f.size > 250_000) return toast.error("Please use an image under 250 KB");
              const r = new FileReader();
              r.onload = () =>
                updateOrg({ organization: { ...orgSettings.organization, logoDataUrl: String(r.result) } });
              r.readAsDataURL(f);
            }}
          />
          {orgSettings.organization.logoDataUrl && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => updateOrg({ organization: { ...orgSettings.organization, logoDataUrl: undefined } })}
            >
              Remove
            </Button>
          )}
          <Button size="sm" variant="secondary" onClick={() => logoRef.current?.click()}>
            Upload logo
          </Button>
        </div>
      </Row>
      <Row title="Brand accent colour" description="Used for primary buttons, active navigation and alerts.">
        <div className="flex items-center gap-2">
          <input
            type="color"
            value={orgSettings.accentColor}
            onChange={(e) => updateOrg({ accentColor: e.target.value })}
            className="size-9 cursor-pointer rounded-lg border border-line"
            aria-label="Accent colour"
          />
          <Button size="sm" variant="ghost" onClick={() => updateOrg({ accentColor: "#E51E25" })}>
            Reset to brand red
          </Button>
        </div>
      </Row>
    </div>
  );
}
function PastelPicker({ value, onChange }: { value: PastelKey; onChange: (c: PastelKey) => void }) {
  return (
    <div className="flex gap-1.5">
      {PASTELS.map((p) => (
        <button
          key={p.key}
          aria-label={p.label}
          aria-pressed={value === p.key}
          onClick={() => onChange(p.key)}
          className={cn(
            PASTEL_CLASS[p.key],
            "size-6 rounded-full border-2 bg-[var(--pastel-bg)]",
            value === p.key ? "border-ink" : "border-transparent",
          )}
        />
      ))}
    </div>
  );
}
