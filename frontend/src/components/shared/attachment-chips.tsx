import { Paperclip } from "@/components/ui/icons";
import type { Attachment } from "@shared/types";
import { fileUrl } from "@/lib/portal";

export function AttachmentChips({ items, large = false }: { items: Attachment[]; large?: boolean }) {
  if (!items.length) return null;
  return (
    <div className={large ? "flex flex-wrap gap-2" : "mt-2 flex flex-wrap gap-1.5"}>
      {items.map((file) => (
        <a key={file.id} href={fileUrl(file.downloadUrl)} download className="max-w-full">
          {file.dataUrl ? (
            // Authenticated previews need the browser's session cookie.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={fileUrl(file.dataUrl)}
              alt={file.name}
              loading="lazy"
              className={`rounded-lg border border-line object-cover ${large ? "h-24" : "h-20"}`}
            />
          ) : (
            <span
              className={`inline-flex max-w-full items-center gap-1.5 rounded-full text-xs ${large ? "h-8 bg-surface px-3" : "h-7 bg-hover px-2.5"}`}
            >
              <Paperclip className="size-3.5 shrink-0" />
              <span className="truncate">{file.name}</span>
            </span>
          )}
        </a>
      ))}
    </div>
  );
}
