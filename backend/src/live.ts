import { config } from "./config";
import { deliver, notifyRegistrations } from "./notifications";
import { produce } from "immer";
import { setDateConfig } from "@shared/dates";
import { runReminderEngine, recordReminders } from "./reminder-engine";
import { getDatabase } from "./database/setup";
import { remember } from "./database/workspace";
import { transaction } from "./database/transaction";

async function tick() {
  // Multiple workers may tick. Commit each new reminder and its fired
  // key against the same workspace revision.
  const updated = await transaction(async (client) => {
    const before = await client.load();
    const data = before.state;
    if (!data.users.length) return;
    const org = data.orgSettings;
    setDateConfig(org);
    const now = new Date();
    const result = runReminderEngine({
      ...data,
      now,
      firedKeys: data.firedReminderKeys,
      lastRunAt: data.lastEngineRunAt,
    });
    // Older requests existed before the bell notifications were added.
    const missing = data.registrationRequests.some((request) => !request.notified);
    if (!result.firedKeys.length && !missing) return;
    const next = produce(data, (draft) => {
      if (result.firedKeys.length) recordReminders(draft, result, now);
      if (missing) notifyRegistrations(draft);
    });
    if (next === data) return;
    return { before, current: await client.persist(before, next) };
  });
  if (updated) {
    remember(updated.current);
    await deliver(updated.before, updated.current);
  }
}

type Listener = (revision: number) => void;
function startLive() {
  const subscribers = new Set<Listener>();
  // One broken browser connection must not stop updates for everyone else.
  const emit = (revision: number) =>
    subscribers.forEach((fn) => {
      try {
        fn(revision);
      } catch {
        subscribers.delete(fn);
      }
    });
  async function watch() {
    const db = await getDatabase();
    const stream = db
      .collection<{ _id: string; revision: number }>("tf_meta")
      .watch([{ $match: { "documentKey._id": "workspace" } }]);
    const revisionOf = (change: NonNullable<Awaited<ReturnType<typeof stream.tryNext>>>) =>
      change.operationType === "update" ? (change.updateDescription.updatedFields?.revision ?? 0) : 0;
    try {
      // Open the cursor before telling browsers to catch up, so no change falls in between.
      const first = await stream.tryNext();
      emit(0);
      if (first) emit(revisionOf(first));
      for await (const change of stream) emit(revisionOf(change));
    } finally {
      await stream.close();
    }
  }
  const retry = () => setTimeout(start, 2000).unref();
  const start = () => void watch().then(retry, retry);
  start();
  return subscribers;
}

// Run even when no browser has opened an event stream since the last restart.
export function startReminders() {
  let lastError: string | undefined;
  const stamp = () => new Date().toLocaleTimeString("en-IN", { hour12: false });
  const schedule = async () => {
    try {
      await tick();
      if (lastError) console.info(`[${stamp()}] Reminder check recovered`);
      lastError = undefined;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";
      if (lastError !== message) console.error(`[${stamp()}] Reminder check failed`, message);
      lastError = message;
    } finally {
      setTimeout(schedule, config.reminderIntervalMs).unref();
    }
  };
  void schedule();
}
let listeners: Set<Listener> | undefined;
export function subscribe(fn: Listener) {
  const active = (listeners ??= startLive());
  active.add(fn);
  return () => active.delete(fn);
}
