import type { AppData, AppActions } from "./actions/types";
import type { WorkspaceScope } from "./types";

export const collections = [
  "users",
  "registrationRequests",
  "tasks",
  "projects",
  "notifications",
  "followUps",
  "queries",
  "adminNotes",
  "reminders",
  "notes",
  "timeEntries",
] as const;
export type Collection = (typeof collections)[number];
export type RecordItem = AppData[Collection][number];

export type Command = {
  id: string;
  actor: string;
  name: keyof AppActions;
  args: unknown[];
  workspace: WorkspaceScope;
};

export interface Change {
  key: Collection;
  changed: RecordItem[];
  removed: string[];
  order?: string[];
}

export type SyncResponse = {
  revision: number;
  data: Partial<AppData>;
  changes?: Change[];
};

export function mergeView(base: AppData, response: SyncResponse): AppData {
  const next = { ...base, ...response.data };
  for (const { key, changed, removed, order } of response.changes ?? []) {
    const byId = new Map<string, RecordItem>(base[key].map((item) => [item.id, item]));
    for (const id of removed) byId.delete(id);
    for (const item of changed) byId.set(item.id, item);
    Object.assign(next, { [key]: order ? order.map((id) => byId.get(id)!) : Array.from(byId.values()) });
  }
  return next;
}
