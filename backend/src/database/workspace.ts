import type { ClientSession, Db } from "mongodb";
import { collections, type Collection, type RecordItem } from "@shared/protocol";
import { emptyData } from "@shared/actions/general";
import type { AppData } from "@shared/actions/types";
import { ApiError } from "../http";

export type Snapshot = { revision: number; state: AppData };
type Meta = {
  _id: string;
  revision: number;
  config: Partial<AppData>;
  order?: Partial<Record<Collection, string[]>>;
};
type DocumentItem = RecordItem & { _id: string };
const workspace = { _id: "workspace" };
const meta = (db: Db) => db.collection<Meta>("tf_meta");
const records = (db: Db, kind: Collection) => db.collection<DocumentItem>("tf_" + kind);

export const history = new Map<number, AppData>();
export function remember({ revision, state }: Snapshot) {
  history.set(revision, state);
  if (history.size > 24) history.delete(history.keys().next().value!);
}

export function workspaceStore(db: Db, session: ClientSession) {
  const options = { session };
  const actions = db.collection<{ _id: string; actor: string; name: string; createdAt: Date }>("tf_actions");
  return {
    async load() {
      const head = await meta(db).findOne(workspace, { session, projection: { revision: 1 } });
      if (!head) throw new ApiError(503, "Workspace is unavailable.");
      const { revision } = head;
      const cached = history.get(revision);
      if (cached) return { revision, state: cached };
      const details = await meta(db).findOne(workspace, options);
      const state = { ...emptyData(), ...details?.config };
      // All collections are read in the same transaction snapshot. Preserve
      // display order across restarts without rewriting unchanged records.
      for (const kind of collections) {
        const order = details?.order?.[kind];
        if (!order?.length) continue;
        const items = await records(db, kind)
          .find({}, { session, projection: { _id: 0 } })
          .toArray();
        const byId = new Map(items.map((item) => [item.id, item]));
        if (order.some((id) => !byId.has(id)) || byId.size !== order.length)
          throw new ApiError(503, "Workspace records are incomplete.");
        Object.assign(state, { [kind]: order.map((id) => byId.get(id)) });
      }
      remember({ revision, state });
      return { revision, state };
    },
    async persist(before: Snapshot, state: AppData) {
      const { orgSettings, userSettings, firedReminderKeys, lastEngineRunAt, queryCounter } = state;
      const config = { orgSettings, userSettings, firedReminderKeys, lastEngineRunAt, queryCounter };
      const revision = before.revision + 1;
      const order = Object.fromEntries(collections.map((kind) => [kind, state[kind].map((item) => item.id)]));
      // All writers touch this document. A concurrent mutation causes a
      // snapshot conflict and the driver retries the entire transaction.
      const result = await meta(db).updateOne(
        { ...workspace, revision: before.revision },
        { $set: { config, revision, order } },
        options,
      );
      if (!result.matchedCount) throw new ApiError(409, "Workspace changed. Try again.");
      for (const kind of collections) {
        if (state[kind] === before.state[kind]) continue;
        const previous = new Map<string, RecordItem>(before.state[kind].map((item) => [item.id, item]));
        const operations = [];
        for (const item of state[kind]) {
          if (previous.get(item.id) !== item) {
            const replacement: DocumentItem = { ...item, _id: item.id };
            operations.push({
              replaceOne: { filter: { _id: item.id }, replacement, upsert: true },
            });
          }
          previous.delete(item.id);
        }
        for (const id of previous.keys()) operations.push({ deleteOne: { filter: { _id: id } } });
        if (operations.length) await records(db, kind).bulkWrite(operations, options);
      }
      return { revision, state };
    },
    async claimAction(id: string, actor: string, name: string) {
      const result = await actions.updateOne(
        { _id: id },
        { $setOnInsert: { actor, name, createdAt: new Date() } },
        { session, upsert: true },
      );
      return !!result.upsertedCount;
    },
  };
}
