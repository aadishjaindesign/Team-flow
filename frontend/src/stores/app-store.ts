"use client";

import axios from "axios";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { create } from "zustand";
import { immer } from "zustand/middleware/immer";
import { DEFAULT_USER_SETTINGS } from "@shared/config/defaults";
import { uid, withOperation } from "@shared/actions/ids";
import { api, errorText } from "@/api/client";
import { currentPortal } from "@/lib/portal";
import { send, fetchChanges } from "@/api/sync";
import { mergeView, type Command, type SyncResponse } from "@shared/protocol";
import type { UserSettings } from "@shared/types";
import { createActions } from "@shared/actions";
import { emptyData } from "@shared/actions/general";
import type { AppActions, AppState, SetState } from "@shared/actions/types";

type Connection = {
  phase: "loading" | "setup" | "login" | "ready" | "unavailable";
  keyRequired: boolean;
  live: boolean;
  saving: boolean;
};
export const useConnection = create<Connection>(() => ({
  phase: "loading",
  keyRequired: false,
  live: false,
  saving: false,
}));

let confirmed = emptyData();
let revision = -1;
let requested = false;
let expectedRevision = -1;
let running = false;
const queue: Command[] = [];
const waiting = new Set<() => void>();
const failed = new WeakSet<Command>();
type Attempt = { command: Command; result: unknown };
// Only set during a synchronous form dispatch, just like withOperation.
let retrying: Attempt | undefined;
function dispatchForm<T>(dispatch: () => T, retry?: Attempt) {
  const previous = retrying;
  retrying = retry;
  try {
    return dispatch();
  } finally {
    retrying = previous;
  }
}

export const useAppStore = create<AppState>()(
  immer((set, get) => {
    const actions = createActions(set as unknown as SetState, get);
    const wrapped = { ...actions };
    for (const name of Object.keys(actions) as (keyof AppActions)[]) {
      if (name === "setWorkspace" || name === "toggleSidebar") continue;
      Object.assign(wrapped, {
        [name]: (...args: unknown[]) => {
          const actor = get().currentUserId;
          const workspace = get().workspace;
          const retry = retrying?.command;
          if (
            retry &&
            retry.actor === actor &&
            retry.workspace === workspace &&
            retry.name === name &&
            JSON.stringify(retry.args) === JSON.stringify(args)
          ) {
            const result = retrying?.result;
            enqueue({ ...retry });
            return result;
          }
          const id = uid("op");
          const result = withOperation(id, () => (actions[name] as (...values: unknown[]) => unknown)(...args));
          enqueue({ name, id, actor, args, workspace });
          return result;
        },
      });
    }
    return { ...emptyData(), ...wrapped };
  }),
);

function enqueue(command: Command) {
  const previous = queue.at(-1);
  // Keep the in-flight request and coalesce unsent slider updates on the same task.
  if (
    queue.length > 1 &&
    command.name === "setManualProgress" &&
    previous?.name === command.name &&
    previous.args[0] === command.args[0]
  )
    queue.pop();
  queue.push(command);
  useConnection.setState({ saving: true });
  void flush();
}

export function saved() {
  const command = queue.at(-1);
  if (!command) return Promise.resolve(true);
  return new Promise<boolean>((resolve) => waiting.add(() => resolve(!failed.has(command))));
}

// Lock synchronously before dispatch. React may not have rendered disabled yet
// when a second submit event or keyboard shortcut arrives.
export function useSaveAction() {
  const lock = useRef(false);
  const previous = useRef<Attempt | undefined>(undefined);
  const [saving, setSaving] = useState(false);
  async function save<T>(dispatch: () => T) {
    if (lock.current) return;
    lock.current = true;
    setSaving(true);
    try {
      const result = dispatchForm(dispatch, previous.current);
      const command = queue.at(-1);
      previous.current = undefined;
      if (await saved()) return { result };
      // The server may have saved it before the connection dropped. Only
      // this draft can reuse its ID, and only if its arguments still match.
      if (command) previous.current = { command, result };
    } finally {
      lock.current = false;
      setSaving(false);
    }
  }
  return { save, saving };
}

function publish() {
  const local = useAppStore.getState();
  const me = confirmed.users.find((u) => u.id === confirmed.currentUserId)!;
  const workspace =
    local.currentUserId &&
    (local.workspace === "all" ? me.workspaceIds.length > 1 : me.workspaceIds.includes(local.workspace))
      ? local.workspace
      : confirmed.workspace;
  useAppStore.setState({ ...confirmed, workspace, sidebarCollapsed: local.sidebarCollapsed });
  useConnection.setState({ phase: "ready" });
}

function receive(response: SyncResponse) {
  if (
    response.data.currentUserId &&
    confirmed.currentUserId &&
    response.data.currentUserId !== confirmed.currentUserId
  ) {
    location.replace(`/${currentPortal()}/dashboard`);
    return;
  }
  confirmed = mergeView(confirmed, response);
  revision = response.revision;
}

// Only one request can advance the acknowledged revision at a time. Optimistic
// state remains visible until pending commands finish, including rapid clicks.
async function flush() {
  if (running) return;
  running = true;
  try {
    while (queue.length || requested || expectedRevision > revision) {
      const command = queue[0];
      try {
        if (command) {
          receive((await send(command, revision)).data);
        } else {
          requested = false;
          expectedRevision = -1;
          const { data } = await fetchChanges(confirmed.currentUserId, revision);
          if ("setup" in data) {
            useConnection.setState({ phase: "setup", keyRequired: data.keyRequired });
            return;
          }
          receive(data);
        }
      } catch (e) {
        if (axios.isAxiosError(e) && e.response?.status === 401) {
          if (confirmed.currentUserId) location.replace(`/${currentPortal()}/login`);
          else useConnection.setState({ phase: "login" });
          return;
        }
        if (command) {
          failed.add(command);
          toast.error("Change could not be saved", { description: errorText(e) });
          requested = true;
        } else {
          useConnection.setState(confirmed.currentUserId ? { live: false } : { phase: "unavailable" });
        }
      } finally {
        if (command) queue.shift();
      }
      if (!queue.length && revision >= 0) publish();
      if (!queue.length && command) {
        useConnection.setState({ saving: false });
        waiting.forEach((resolve) => resolve());
        waiting.clear();
      }
    }
  } finally {
    running = false;
  }
}

export function refresh(target = 0) {
  if (target && target <= revision) return;
  if (target) expectedRevision = Math.max(expectedRevision, target);
  else requested = true;
  void flush();
}

export async function signOut() {
  await saved();
  try {
    await api.post("/session", { action: "logout" });
    location.replace(`/${currentPortal()}/login`);
  } catch (e) {
    toast.error(errorText(e));
  }
}

export function useCurrentUser() {
  return useAppStore((s) => s.users.find((u) => u.id === s.currentUserId)!);
}
export function useUserSettings(): UserSettings {
  return useAppStore((s) => s.userSettings[s.currentUserId] ?? DEFAULT_USER_SETTINGS);
}
