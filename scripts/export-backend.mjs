// Builds a self-contained copy of the backend (with the shared code it imports) for a
// backend-only repository, e.g. one a hosting panel deploys from.
// Usage: node scripts/export-backend.mjs [target-directory]   (default: build/backend-repo)
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";

const root = resolve(import.meta.dirname, "..");
const target = resolve(process.argv[2] ?? join(root, "build/backend-repo"));
const read = (path) => JSON.parse(readFileSync(join(root, path), "utf8"));
const write = (path, text) => writeFileSync(join(target, path), text);
const json = (value) => JSON.stringify(value, null, 2) + "\n";

// Keep the target's .git, node_modules, dist and .env files; replace everything else.
mkdirSync(target, { recursive: true });
const keep = /^(\.git|node_modules|dist|\.env(\..+)?)$/;
for (const name of readdirSync(target))
  if (!keep.test(name) || name === ".env.example") rmSync(join(target, name), { recursive: true, force: true });

for (const dir of ["src", "tests"]) cpSync(join(root, "backend", dir), join(target, dir), { recursive: true });
cpSync(join(root, "shared/src"), join(target, "shared/src"), { recursive: true });
cpSync(join(root, "backend/.env.example"), join(target, ".env.example"));
cpSync(join(root, ".npmrc"), join(target, ".npmrc"));

const backend = read("backend/package.json");
const rootPackage = read("package.json");
const devTools = Object.fromEntries(
  ["typescript", "@types/node", "vite", "vitest"].map((name) => [name, rootPackage.devDependencies[name]]),
);
write(
  "package.json",
  json({
    name: backend.name,
    private: true,
    version: backend.version,
    type: "module",
    engines: rootPackage.engines,
    scripts: {
      dev: backend.scripts.dev,
      build: backend.scripts.build,
      start: backend.scripts.start,
      typecheck: "tsc --noEmit",
      test: "vitest run",
      check: "npm run typecheck && npm test",
      "mongo:check": "node src/database/check-mongo.mjs",
      "admin:reset-password": "node dist/reset-admin-password.js",
    },
    dependencies: backend.dependencies,
    devDependencies: Object.fromEntries(Object.entries({ ...backend.devDependencies, ...devTools }).sort()),
  }),
);
write(
  "tsconfig.json",
  json({
    compilerOptions: {
      ...read("tsconfig.base.json").compilerOptions,
      allowJs: true,
      types: ["node"],
      paths: { "@shared/*": ["./shared/src/*"] },
    },
    include: ["src/**/*", "tests/**/*", "shared/src/**/*"],
    exclude: ["node_modules", "dist"],
  }),
);
write(
  "vitest.config.mts",
  readFileSync(join(root, "vitest.config.mts"), "utf8")
    .replace('resolve("../shared/src")', 'resolve("shared/src")')
    .replace("// npm runs each workspace script from the corresponding app directory.\n", ""),
);
write("shared/package.json", json({ private: true, type: "module" }));
write(".gitignore", ["node_modules/", "dist/", ".env*", "!.env.example", "*.tsbuildinfo", ".DS_Store", ""].join("\n"));
write(
  "README.md",
  `# TeamFlow backend

Generated from the TeamFlow monorepo with \`node scripts/export-backend.mjs\`. Edit the code there
(\`backend/src\`, \`shared/src\`) and export again; changes made only here are overwritten.

## Deploy (Hostinger Node.js app or any Node 22+ host)

| Setting       | Value            |
| ------------- | ---------------- |
| Install       | \`npm install\`    |
| Build command | \`npm run build\`  |
| Entry file    | \`dist/server.js\` (or start command \`npm start\`) |

Environment variables: \`MONGO_URL\`, \`JWT_SECRET\`, \`APP_ORIGIN\`, \`TEAMFLOW_SETUP_KEY\`,
\`VAPID_PUBLIC_KEY\`, \`VAPID_PRIVATE_KEY\`, \`VAPID_CONTACT\` (see \`.env.example\`).
Leave \`API_HOST\` and \`API_PORT\` unset on a host that provides \`PORT\`; the API then listens on 0.0.0.0:$PORT.
Check \`/api/health\` after deploying: it should return \`{"ok":true,"database":"mongodb"}\`.
`,
);
const lock = spawnSync("npm", ["install", "--package-lock-only", "--ignore-scripts", "--no-audit", "--no-fund"], {
  cwd: target,
  stdio: "inherit",
});
if (lock.status !== 0 || !existsSync(join(target, "package-lock.json")))
  throw Error("Could not create package-lock.json");
console.log("Backend exported to " + target);
