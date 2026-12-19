import { createFollowUpSlice } from "./followups";
import { createGeneralSlice } from "./general";
import { createHelpDeskSlice } from "./helpdesk";
import { createTaskSlice } from "./tasks";
import type { AppActions, GetState, SetState } from "./types";

export function createActions(set: SetState, get: GetState): AppActions {
  return {
    ...createGeneralSlice(set),
    ...createTaskSlice(set, get),
    ...createFollowUpSlice(set, get),
    ...createHelpDeskSlice(set, get),
  };
}
