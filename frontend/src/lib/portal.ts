import { apiBase, type Portal } from "@shared/portal";

// Requests made outside React (live events, uploads and the store) use this tab's URL.
export function currentPortal(): Portal {
  return window.location.pathname.startsWith("/admin/") ? "admin" : "employee";
}

// The static (out) build has no server of its own, so it is built with the API's
// address, e.g. https://api.example.com. Empty means /api on this same site.
export const API_ORIGIN = (process.env.NEXT_PUBLIC_API_ORIGIN ?? "").trim().replace(/\/+$/, "");
// Cookies only go to another address when the request asks for them.
export const sendCredentials = API_ORIGIN !== "";

export function apiUrl(portal: Portal = currentPortal()) {
  return API_ORIGIN + apiBase(portal);
}

// Attachment metadata is shared across roles. Resolve it for the viewer only on display.
export function fileUrl(path?: string) {
  return path?.replace(/^\/api\//, apiUrl() + "/");
}
