"use client";
import { useEffect, useState } from "react";
import { DownloadSimpleIcon } from "@phosphor-icons/react/dist/icons/DownloadSimple";
import { useConnection } from "@/stores/app-store";

interface InstallPrompt extends Event {
  prompt: () => Promise<void>;
}

export function Connection() {
  const { live, saving } = useConnection();
  const [install, setInstall] = useState<InstallPrompt>();
  useEffect(() => {
    function offer(event: Event) {
      event.preventDefault();
      setInstall(event as InstallPrompt);
    }
    window.addEventListener("beforeinstallprompt", offer);
    return () => window.removeEventListener("beforeinstallprompt", offer);
  }, []);
  const label = saving ? "Saving…" : live ? "Live" : "Connecting…";
  return (
    <div className="flex items-center gap-2">
      {install && (
        <button
          aria-label="Install TeamFlow"
          title="Install TeamFlow"
          className="rounded-lg p-2 text-fg-2 hover:bg-hover"
          onClick={() => {
            void install.prompt();
            setInstall(undefined);
          }}
        >
          <DownloadSimpleIcon size={18} weight="fill" />
        </button>
      )}
      <span
        role="status"
        title={label}
        aria-label={label}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-fg-2"
      >
        <span className={`size-2 rounded-full ${saving ? "bg-info" : live ? "bg-success" : "bg-warning"}`} />
        <span className="hidden xl:inline">{label}</span>
      </span>
    </div>
  );
}
