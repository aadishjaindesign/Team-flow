import type { MetadataRoute } from "next";

// A static file, so it also works in the exported (out) build.
export const dynamic = "force-static";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "TeamFlow",
    short_name: "TeamFlow",
    description: "Tasks, follow-ups, reminders and a private help desk for your team.",
    id: "/",
    scope: "/",
    start_url: "/employee/login",
    display: "standalone",
    background_color: "#F8F9FB",
    theme_color: "#E51E25",
    orientation: "portrait-primary",
    categories: ["productivity", "business"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/icons/icon.svg", sizes: "any", type: "image/svg+xml" },
    ],
    shortcuts: [
      { name: "My Tasks", url: "/employee/my-tasks" },
      { name: "Follow-Ups", url: "/employee/follow-ups" },
      { name: "Ask Admin", url: "/employee/help-desk" },
      { name: "Super Admin", url: "/admin/login" },
    ],
  };
}
