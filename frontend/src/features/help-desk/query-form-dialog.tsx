"use client";
import { PRIORITIES } from "@shared/types";

import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, Lock, Paperclip, ShieldCheck, X } from "@/components/ui/icons";
import { usePanelRouter } from "@/lib/panel-navigation";
import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/overlay";
import { useMyTasks } from "@/hooks/use-data";
import { PRIORITY, PRIVACY_MESSAGE } from "@shared/constants";
import { fmtDateTime } from "@shared/dates";
import { useUploads } from "@/hooks/use-uploads";
import { useAppStore, useSaveAction } from "@/stores/app-store";
import { useUI } from "@/stores/ui-store";
import type { Attachment, Priority, QueryCategory } from "@shared/types";

const schema = z.object({
  title: z.string().trim().min(4, "Add a short title (at least 4 characters)"),
  description: z.string().trim().min(10, "Describe your query in a little more detail"),
  category: z.string(),
  priority: z.enum(PRIORITIES),
  relatedTaskId: z.string().optional(),
});
type Values = z.infer<typeof schema>;

export function QueryFormDialog() {
  const state = useUI((s) => s.queryForm);
  const close = useUI((s) => s.closeQueryForm);
  return (
    <Dialog open={state.open} onOpenChange={(o) => !o && close()}>
      {state.open && <Inner />}
    </Dialog>
  );
}

function Inner() {
  const state = useUI((s) => s.queryForm);
  const close = useUI((s) => s.closeQueryForm);
  const router = usePanelRouter();
  const categories = useAppStore((s) => s.orgSettings.helpDeskCategories);
  const submitQuery = useAppStore((s) => s.submitQuery);
  const { save, saving } = useSaveAction();
  const myTasks = useMyTasks();
  const [files, setFiles] = useState<Attachment[]>([]);
  const [done, setDone] = useState<{ id: string; code: string; at: string } | null>(null);
  const { upload, uploading } = useUploads();
  const ref = useRef<HTMLInputElement>(null);
  const { register, handleSubmit, formState } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: state.initial?.title ?? "",
      description: "",
      category:
        state.initial?.category && categories.includes(state.initial.category) ? state.initial.category : categories[0],
      priority: state.initial?.priority ?? "medium",
      relatedTaskId: state.initial?.relatedTaskId ?? "",
    },
  });

  const onSubmit = async (v: Values) => {
    if (uploading || done) return;
    const sent = await save(() =>
      submitQuery({
        title: v.title,
        description: v.description,
        category: v.category as QueryCategory,
        priority: v.priority as Priority,
        relatedTaskId: v.relatedTaskId || undefined,
        attachments: files,
      }),
    );
    if (!sent) return;
    const query = useAppStore.getState().queries.find((q) => q.id === sent.result.id);
    // The write was acknowledged. Even a stale client must not offer to send it again.
    setDone(query ? { id: query.id, code: query.code, at: query.createdAt } : { id: "", code: "", at: "" });
  };

  if (done)
    return (
      <DialogContent size="sm">
        <div className="flex flex-col items-center gap-3 px-6 pb-6 pt-8 text-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-success-soft text-success">
            <CheckCircle2 className="size-7" />
          </span>
          <DialogTitle>Query sent privately</DialogTitle>
          <DialogDescription>
            {done.code && (
              <>
                Your query <span className="font-medium text-fg">{done.code}</span> was submitted on{" "}
                {fmtDateTime(done.at)}.{" "}
              </>
            )}
            Your query is in Ask Admin. You&apos;ll be notified when the Super Admin replies.
          </DialogDescription>
          <div className="mt-2 flex w-full flex-col gap-2 sm:flex-row">
            <Button variant="secondary" className="flex-1" onClick={close}>
              Close
            </Button>
            <Button
              variant="dark"
              className="flex-1"
              onClick={() => {
                close();
                router.push(done.id ? `/help-desk?q=${done.id}` : "/help-desk");
              }}
            >
              {done.id ? "View my query" : "View my queries"}
            </Button>
          </div>
        </div>
      </DialogContent>
    );

  return (
    <DialogContent size="md" aria-describedby={undefined}>
      <form onSubmit={handleSubmit(onSubmit)} className="flex min-h-0 flex-1 flex-col" noValidate>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Lock className="size-5 text-brand" /> Ask Admin
          </DialogTitle>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-4" inert={saving}>
          <div className="flex gap-3 rounded-[12px] border border-success/25 bg-success-soft p-3 text-[13px] leading-relaxed text-fg">
            <ShieldCheck className="mt-0.5 size-[18px] shrink-0 text-success" />
            <p>{PRIVACY_MESSAGE}</p>
          </div>
          <Field label="Query title" htmlFor="q-title" error={formState.errors.title?.message} required>
            <Input
              id="q-title"
              autoFocus
              placeholder="e.g. Premiere Pro crashes during export"
              {...register("title")}
              aria-invalid={!!formState.errors.title}
            />
          </Field>
          <Field label="Description" htmlFor="q-desc" error={formState.errors.description?.message} required>
            <Textarea
              id="q-desc"
              rows={4}
              placeholder="Explain your doubt, issue or request…"
              {...register("description")}
              aria-invalid={!!formState.errors.description}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Category">
              <Select {...register("category")}>
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Priority">
              <Select {...register("priority")}>
                {(Object.keys(PRIORITY) as Priority[]).map((p) => (
                  <option key={p} value={p}>
                    {PRIORITY[p].label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Related task (optional)">
            <Select {...register("relatedTaskId")}>
              <option value="">— None —</option>
              {myTasks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Attachment (optional)">
            <div className="flex flex-wrap items-center gap-2">
              {files.map((f) => (
                <span key={f.id} className="inline-flex h-8 items-center gap-1.5 rounded-full bg-hover px-3 text-xs">
                  <Paperclip className="size-3.5" /> {f.name}
                  <button
                    type="button"
                    onClick={() => setFiles((l) => l.filter((x) => x.id !== f.id))}
                    aria-label={`Remove ${f.name}`}
                  >
                    <X className="size-3" />
                  </button>
                </span>
              ))}
              <input
                ref={ref}
                type="file"
                hidden
                multiple
                onChange={async (e) => {
                  const atts = await upload(e.target.files);
                  setFiles((l) => [...l, ...atts]);
                  e.target.value = "";
                }}
              />
              <Button type="button" size="sm" variant="secondary" onClick={() => ref.current?.click()}>
                <Paperclip /> Attach file
              </Button>
            </div>
          </Field>
        </DialogBody>
        <DialogFooter>
          <p className="mr-auto hidden items-center gap-1.5 text-xs text-fg-3 sm:flex">
            <Lock className="size-3.5" /> Visible only to you and the Super Admin
          </p>
          <Button variant="ghost" onClick={close} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving || formState.isSubmitting || uploading} variant="primary">
            {uploading ? "Uploading…" : saving || formState.isSubmitting ? "Sending…" : "Send privately"}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
