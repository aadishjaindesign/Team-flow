import { resolve } from "node:path";
import { MAX_UPLOAD_BYTES } from "../shared/src/config/limits";
import type { NextConfig } from "next";

// `npm run build:static` writes a plain `out` folder for static hosting.
// It has no server, so redirects and the /api proxy are not part of it.
const staticExport = process.env.TEAMFLOW_STATIC_EXPORT === "1" || process.env.npm_lifecycle_event === "build:static";

if (staticExport && !process.env.NEXT_PUBLIC_API_ORIGIN?.trim())
  console.warn(
    "Static build without NEXT_PUBLIC_API_ORIGIN: set apiOrigin in out/config.json to the TeamFlow API address, or the app calls /api on its own site.",
  );

const nextConfig: NextConfig = {
  reactStrictMode: true,
  devIndicators: false,
  ...(staticExport
    ? // Folder-style pages (admin/dashboard/index.html) open on any static host without rewrite rules.
      { output: "export", trailingSlash: true }
    : {
        redirects() {
          const oldPage =
            "/:page(dashboard|team|my-tasks|tasks|follow-ups|calendar|projects|approvals|help-desk|notifications|notes|reports|settings)";
          return Promise.resolve([
            { source: "/admin", destination: "/admin/login", permanent: false },
            // Keep previous bookmarks usable. The API still verifies each session.
            {
              source: oldPage,
              has: [{ type: "cookie" as const, key: "teamflow_admin_session" }],
              missing: [{ type: "cookie" as const, key: "teamflow_employee_session" }],
              destination: "/admin/:page",
              permanent: false,
            },
            { source: oldPage, destination: "/employee/:page", permanent: false },
          ]);
        },
      }),
  experimental: { proxyClientMaxBodySize: MAX_UPLOAD_BYTES },
  turbopack: {
    root: resolve(process.cwd(), ".."),
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
};

export default nextConfig;
