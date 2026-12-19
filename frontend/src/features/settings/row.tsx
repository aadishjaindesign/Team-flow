"use client";

export function Row({
  title,
  description,
  children,
  badge,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
  badge?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 border-b border-line py-4 last:border-b-0 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="flex items-center gap-2 text-sm font-medium">
          {title} {badge}
        </p>
        {description && <p className="text-xs text-fg-3">{description}</p>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}
