import { config } from "../config";
import { deliver } from "../notifications";
import { history, remember } from "../database/workspace";
import { transaction } from "../database/transaction";
import { actorId } from "../auth";
import { allow, json, readBody } from "../http";
import { execute } from "../commands";
import { envelope } from "../schema";
import { syncView } from "../view";

export function GET(request: Request) {
  return transaction(async (client) => {
    const { state, revision } = await client.load();
    if (!state.users.length) return json({ setup: true, keyRequired: !!config.setupKey });
    const id = await actorId(client, request);
    const params = new URL(request.url).searchParams;
    const previous = params.get("actor") === id ? history.get(Number(params.get("revision"))) : undefined;
    return json(syncView(state, revision, id, previous));
  });
}

export async function POST(request: Request) {
  const op = envelope.parse(await readBody(request));
  const { current: snapshot, previous } = await transaction(async (client) => {
    const before = await client.load();
    const id = await actorId(client, request);
    allow(id === op.actor, "Your sign-in changed. Reload the app.");
    if (!(await client.claimAction(op.id, id, op.name))) return { current: before, previous: before };
    return { current: await client.persist(before, await execute(client, before.state, op)), previous: before };
  });
  remember(snapshot);
  void deliver(previous, snapshot).catch((error) => console.error("Push delivery failed", error));
  return json(syncView(snapshot.state, snapshot.revision, op.actor, history.get(op.revision)));
}
