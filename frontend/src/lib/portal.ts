import { apiBase, type Portal } from "@shared/portal";

// Requests made outside React (live events, uploads and the store) use this tab's URL.
export function currentPortal(): Portal {
  return window.location.pathname.startsWith("/admin/") ? "admin" : "employee";
}

// The static (out) build has no server of its own, so it needs the API's address,
// e.g. https://api.example.com. /config.json sets it after the build (edit it on the host);
// NEXT_PUBLIC_API_ORIGIN at build time is the fallback. Empty means /api on this same site.
const BUILT_API_ORIGIN = origin(process.env.NEXT_PUBLIC_API_ORIGIN);
let configured = "";
let loading: Promise<void> | undefined;

function origin(value: unknown) {
  if (typeof value !== "string" || !value.trim()) return "";
  try {
    const url = new URL(value.trim());
    if (url.protocol === "https:" || url.protocol === "http:") return url.origin;
  } catch {}
  console.error(`TeamFlow: ignoring API address ${JSON.stringify(value)}. Use a full URL like https://api.example.com`);
  return "";
}

/** Reads /config.json once. Every API request waits for it. */
export function loadApiConfig() {
  loading ??= fetch("/config.json", { cache: "no-store", signal: AbortSignal.timeout(5000) })
    .then((response) => (response.ok ? response.json() : {}))
    .then((config: { apiOrigin?: unknown }) => {
      configured = origin(config.apiOrigin);
    })
    .catch(() => undefined);
  return loading;
}

const apiOrigin = () => configured || BUILT_API_ORIGIN;
// Cookies only go to another address when the request asks for them.
export const sendCredentials = () => apiOrigin() !== "";

export function apiUrl(portal: Portal = currentPortal()) {
  return apiOrigin() + apiBase(portal);
}

// Attachment metadata is shared across roles. Resolve it for the viewer only on display.
export function fileUrl(path?: string) {
  return path?.replace(/^\/api\//, apiUrl() + "/");
}
