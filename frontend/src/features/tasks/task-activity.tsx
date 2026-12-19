"use client";

import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/controls";
import { Avatar } from "@/components/ui/display";
import { Textarea } from "@/components/ui/form";
import { useUsersMap } from "@/hooks/use-data";
import { cn } from "@/lib/utils";
import { useAppStore, useSaveAction } from "@/stores/app-store";
import { fmtRelativeDateTime, timeAgo } from "@shared/dates";
import type { Task } from "@shared/types";
import { useState } from "react";
import { SubmissionView } from "./submission-dialogs";

export function TaskActivity({ task, now }: { task: Task; now: Date }) {
  const users = useUsersMap();
  const store = useAppStore.getState;
  const { save, saving } = useSaveAction();
  const [comment, setComment] = useState("");
  return (
    <Tabs defaultValue="comments">
      <TabsList>
        <TabsTrigger value="comments">Comments · {task.comments.length}</TabsTrigger>
        <TabsTrigger value="activity">Activity</TabsTrigger>
        <TabsTrigger value="approvals">Approval history</TabsTrigger>
      </TabsList>
      <TabsContent value="comments" className="pt-4">
        <div className="flex flex-col gap-3">
          {task.comments.map((c) => (
            <div key={c.id} className="flex gap-2.5">
              <Avatar user={users[c.authorId]} size={28} />
              <div className="min-w-0 flex-1 rounded-[12px] bg-surface-2 px-3 py-2">
                <p className="text-xs">
                  <span className="font-medium">{users[c.authorId]?.name}</span>
                  <span className="text-fg-3"> · {timeAgo(c.createdAt, now)}</span>
                </p>
                <p className="mt-0.5 whitespace-pre-wrap text-[13px]">
                  {c.body.split(/(@[A-Za-z]+)/g).map((part, i) =>
                    part.startsWith("@") ? (
                      <span key={i} className="font-medium text-info">
                        {part}
                      </span>
                    ) : (
                      part
                    ),
                  )}
                </p>
              </div>
            </div>
          ))}
          <form
            className="flex flex-col gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!comment.trim()) return;
              if (!(await save(() => store().addComment(task.id, comment)))) return;
              setComment("");
            }}
          >
            <Textarea
              disabled={saving}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Write a comment… use @name to mention someone"
              rows={2}
            />
            <Button type="submit" size="sm" variant="dark" className="self-end" disabled={saving || !comment.trim()}>
              {saving ? "Sending…" : "Comment"}
            </Button>
          </form>
        </div>
      </TabsContent>
      <TabsContent value="activity" className="pt-4">
        <ol className="relative flex flex-col gap-3 border-l border-line pl-4">
          {task.activity.map((a) => (
            <li key={a.id} className="relative text-[13px]">
              <span className="absolute -left-[21px] top-1.5 size-2.5 rounded-full border-2 border-surface bg-line-strong" />
              <span className="font-medium">{users[a.actorId]?.name ?? "System"}</span>{" "}
              <span className="text-fg-2">{a.action}</span>
              {a.detail && <span className="text-fg-3"> · {a.detail}</span>}
              <span className="block text-[11px] text-fg-3">{fmtRelativeDateTime(a.at, now)}</span>
            </li>
          ))}
        </ol>
      </TabsContent>
      <TabsContent value="approvals" className="flex flex-col gap-3 pt-4">
        {task.submissions.length === 0 && <p className="text-[13px] text-fg-3">No submissions yet.</p>}
        {[...task.submissions].reverse().map((s) => {
          const decisions = task.approvals.filter((a) => a.submissionId === s.id);
          return (
            <div key={s.id} className="flex flex-col gap-2">
              <SubmissionView s={s} />
              {decisions.map((d) => (
                <p
                  key={d.id}
                  className={cn(
                    "ml-4 rounded-lg px-3 py-2 text-[13px]",
                    d.decision === "approved" ? "bg-success-soft text-success" : "bg-warning-soft text-warning",
                  )}
                >
                  {d.decision === "approved" ? "Approved" : "Revision requested"} by {users[d.reviewerId]?.name} ·{" "}
                  {fmtRelativeDateTime(d.at, now)}
                  {d.feedback && <span className="block text-fg">“{d.feedback}”</span>}
                </p>
              ))}
            </div>
          );
        })}
      </TabsContent>
    </Tabs>
  );
}
