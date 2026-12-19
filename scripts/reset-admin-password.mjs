import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

if (existsSync(new URL("../backend/src/reset-admin-password.ts", import.meta.url))) {
  // Development uses the current source. The deployment archive needs no dev dependencies.
  const { tsImport } = await import("tsx/esm/api");
  await tsImport("../backend/src/reset-admin-password.ts", {
    parentURL: import.meta.url,
    tsconfig: fileURLToPath(new URL("../backend/tsconfig.json", import.meta.url)),
  });
} else {
  await import("../backend/dist/reset-admin-password.js");
}
