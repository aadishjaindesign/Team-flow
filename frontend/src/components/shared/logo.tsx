import { cn } from "@/lib/utils";

/** Original TeamFlow mark: two flowing strokes meeting in a check. */
export function LogoMark({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" className={className} aria-hidden>
      <rect width="32" height="32" rx="9" fill="var(--brand)" />
      <path d="M8.5 11.5h9.5" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M8.5 17h5.5" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" opacity=".75" />
      <path
        d="M15.5 20.5l3 3 6-8"
        stroke="#fff"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </svg>
  );
}

export function Logo({
  collapsed,
  className,
  logoDataUrl,
}: {
  collapsed?: boolean;
  className?: string;
  logoDataUrl?: string;
}) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      {logoDataUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logoDataUrl} alt="Organisation logo" className="size-8 rounded-[9px] object-cover" />
      ) : (
        <LogoMark />
      )}
      {!collapsed && (
        <span className="text-[17px] font-semibold tracking-[-0.02em] text-fg">
          Team<span className="text-brand">Flow</span>
        </span>
      )}
    </div>
  );
}
