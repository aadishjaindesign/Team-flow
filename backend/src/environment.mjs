import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { loadEnvFile } from "node:process";
import { fileURLToPath } from "node:url";

// Both src/ and the compiled dist/ directory are one level below backend/.
const root = fileURLToPath(new URL("../../", import.meta.url));
for (const name of ["backend/.env.local", ".env.local", "backend/.env", ".env"]) {
  const path = resolve(root, name);
  if (existsSync(path)) loadEnvFile(path);
}
