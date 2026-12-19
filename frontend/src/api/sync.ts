import axios from "axios";
import type { Command, SyncResponse } from "@shared/protocol";
import { api } from "./client";

type Setup = { setup: true; keyRequired: boolean };

export function fetchChanges(actor: string, revision: number) {
  return api.get<SyncResponse | Setup>("/sync", { params: { actor, revision } });
}

// A retry reuses the same command ID so a lost response cannot duplicate a change.
export async function send(command: Command, revision: number) {
  const body = JSON.stringify({ ...command, revision }, (_, v) => (v === undefined ? null : v));
  const post = () => api.post<SyncResponse>("/sync", body, { headers: { "Content-Type": "application/json" } });
  try {
    return await post();
  } catch (e) {
    if (axios.isAxiosError(e) && !e.response && navigator.onLine) return post();
    throw e;
  }
}
