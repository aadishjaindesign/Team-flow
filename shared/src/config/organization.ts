import type { Department } from "../types";

// Rename labels freely, but keep the IDs of saved workspaces stable.
const PRIMARY = "ws_jains";
const SECONDARY = "ws_kreach";

export const WORKSPACES = [
  { id: PRIMARY, name: "Main workspace", shortName: "MW", color: "red" },
  { id: SECONDARY, name: "Secondary workspace", shortName: "SW", color: "lavender" },
] as const;
export const WORKSPACE_IDS = WORKSPACES.map((w) => w.id);
export const DEFAULT_WORKSPACE = WORKSPACES[0].id;
export const OWNER_DEPARTMENT = "dep_mgmt";
export const DEFAULT_DEPARTMENT = "dep_general";

export const DEPARTMENTS: Department[] = [
  { id: OWNER_DEPARTMENT, name: "Management", workspaceIds: WORKSPACE_IDS, color: "grey" },
  { id: DEFAULT_DEPARTMENT, name: "General", workspaceIds: WORKSPACE_IDS, color: "grey" },
  { id: "dep_design", name: "Graphic Designing", workspaceIds: WORKSPACE_IDS, color: "blue" },
  { id: "dep_video", name: "Video Editing", workspaceIds: [SECONDARY], color: "lavender" },
  { id: "dep_marketing", name: "Digital Marketing", workspaceIds: [SECONDARY, PRIMARY], color: "peach" },
  { id: "dep_web", name: "Web Development", workspaceIds: [SECONDARY, PRIMARY], color: "mint" },
  { id: "dep_uiux", name: "UI/UX Designing", workspaceIds: [SECONDARY], color: "yellow" },
  { id: "dep_counselling", name: "Counselling", workspaceIds: [PRIMARY], color: "pink" },
  { id: "dep_accounts", name: "Accounts", workspaceIds: WORKSPACE_IDS, color: "grey" },
  { id: "dep_faculty", name: "Faculty", workspaceIds: [PRIMARY], color: "mint" },
  { id: "dep_admin", name: "Administration", workspaceIds: [PRIMARY], color: "grey" },
];
