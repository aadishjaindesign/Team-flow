import type { RoleKey } from "./types";

export type Portal = "admin" | "employee";

export function portalFor(role: RoleKey): Portal {
  return role === "super_admin" ? "admin" : "employee";
}

export function apiBase(portal: Portal) {
  return portal === "admin" ? "/api/admin" : "/api";
}
