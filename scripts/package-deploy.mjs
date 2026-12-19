import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync } from "node:fs";

// Package only runtime inputs. In particular, do not archive the project root,
// local database files, Next.js dev state, test fixtures or environment files.
const output = "build/teamflow-production.tar.gz";
mkdirSync("build", { recursive: true });
const manifests = readdirSync("frontend/.next", { withFileTypes: true })
  .filter((file) => file.isFile() && /^(BUILD_ID|.+\.json|required-server-files\.js)$/.test(file.name))
  .map((file) => "frontend/.next/" + file.name);

execFileSync(
  "tar",
  [
    "-czf",
    output,
    "package.json",
    "package-lock.json",
    "tsconfig.base.json",
    "docs/deployment.md",
    "backend/package.json",
    "backend/.env.example",
    "backend/src/environment.mjs",
    "backend/src/config/db.mjs",
    "backend/src/database/check-mongo.mjs",
    "backend/dist/server.js",
    "backend/dist/reset-admin-password.js",
    "scripts/reset-admin-password.mjs",
    "frontend/package.json",
    "frontend/.env.example",
    "frontend/tsconfig.json",
    "frontend/next.config.ts",
    "shared/package.json",
    "shared/src/config/limits.ts",
    "frontend/public",
    "frontend/.next/server",
    "frontend/.next/static",
    ...manifests,
  ],
  { stdio: "inherit" },
);
console.log("Deployment archive written to", output);
