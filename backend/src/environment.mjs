import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { fileURLToPath } from "node:url";

// Both src/ and the compiled dist/ directory are one level below the backend package:
// backend/ in this monorepo, or the repo root of the standalone backend export.
const backend = fileURLToPath(new URL("../", import.meta.url));
const root = fileURLToPath(new URL("../../", import.meta.url));
const standalone = !existsSync(root + "shared/src") && existsSync(backend + "shared/src");
const files = standalone
  ? [backend + ".env.local", backend + ".env"]
  : [backend + ".env.local", root + ".env.local", backend + ".env", root + ".env"];
// loadEnvFile never overrides variables the host already set.
for (const path of files) if (existsSync(path)) loadEnvFile(path);
