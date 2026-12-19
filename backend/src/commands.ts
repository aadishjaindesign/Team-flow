import { createActions } from "@shared/actions";
import { withOperation } from "@shared/actions/ids";
import type { AppData, AppState } from "@shared/actions/types";
import { setDateConfig } from "@shared/dates";
import type { Attachment, User } from "@shared/types";
import { produce } from "immer";
import type { Store } from "./database/transaction";
import { allow } from "./http";
import { validate, type Operation } from "./schema";
import { viewer } from "./view";

import { authorize } from "./authorize";

async function validateFiles(client: Store, actor: string, args: unknown[]) {
  for (const input of args) {
    if (!input || typeof input !== "object") continue;
    const files = Array.isArray(input)
      ? input
      : "uploadedBy" in input
        ? [input]
        : "attachments" in input
          ? (input.attachments as Attachment[])
          : [];
    for (const file of files ?? []) {
      const stored = await client.metadata(file.id, actor);
      allow(
        stored &&
          file.uploadedBy === actor &&
          Object.keys(file).every((k) => file[k] === stored[k as keyof Attachment]),
      );
    }
  }
}

export async function execute(client: Store, state: AppData, op: Operation) {
  const args = validate(op);
  const me = viewer(state, op.actor);
  authorize(state, me, op, args);
  await validateFiles(client, me.id, args);
  if (op.name === "setUserStatus" || op.name === "updateUser") {
    const target = state.users.find((u) => u.id === args[0])!;
    const email = (args[1] as User)?.email;
    const emailChanged = !!email && email !== target.email;
    if (emailChanged) allow(target.id !== me.id, "Owner email cannot be changed here.");
    if (emailChanged || args[1] === "inactive") await client.revokeUser(target.id, emailChanged);
  }
  const org = state.orgSettings;
  setDateConfig(org);
  const next = produce(state, (draft) => {
    draft.currentUserId = me.id;
    draft.workspace = op.workspace;
    const get = () => draft as AppState;
    const actions = createActions((fn) => fn(get()), get);
    withOperation(op.id, () => (actions[op.name] as (...args: unknown[]) => unknown)(...args));
  });
  if (next.registrationRequests !== state.registrationRequests) {
    for (const request of state.registrationRequests) {
      if (!request.hasPassword || next.registrationRequests.some((r) => r.id === request.id)) continue;
      const password = await client.removeRegistrationPassword(request.id);
      // A direct invite or email change must never adopt an unreviewed password.
      if (op.name === "addUser" && args[1] === request.id) {
        const employee = next.users.find((u) => u.email === request.email);
        allow(employee && password, "Registration is incomplete. Please ask the employee to register again.");
        await client.createPassword(employee.id, password);
      }
    }
  }
  return next;
}
