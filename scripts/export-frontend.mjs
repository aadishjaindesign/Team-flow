// Builds a self-contained copy of the frontend (with the shared code it imports) for a
// frontend-only repository, e.g. one a hosting panel deploys from.
// Usage: node scripts/export-frontend.mjs [target-directory]   (default: build/frontend-repo)
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";

const root = resolve(import.meta.dirname, "..");
const target = resolve(process.argv[2] ?? join(root, "build/frontend-repo"));
const read = (path) => readFileSync(join(root, path), "utf8");
const readJson = (path) => JSON.parse(read(path));
const write = (path, text) => writeFileSync(join(target, path), text);
const json = (value) => JSON.stringify(value, null, 2) + "\n";
// The monorepo keeps shared/ next to frontend/; here it sits inside the app. Fail loudly if a path moved.
function rewrite(path, pairs) {
  let text = read(path);
  for (const [from, to] of pairs) {
    if (!text.includes(from)) throw Error(`${path}: expected to find ${JSON.stringify(from)}`);
    text = text.replaceAll(from, to);
  }
  return text;
}

// Keep the target's .git, node_modules, build output and .env files; replace everything else.
mkdirSync(target, { recursive: true });
const keep = /^(\.git|node_modules|\.next|out|\.env(\..+)?)$/;
for (const name of readdirSync(target))
  if (!keep.test(name) || name === ".env.example") rmSync(join(target, name), { recursive: true, force: true });

for (const dir of ["src", "public", "tests"])
  cpSync(join(root, "frontend", dir), join(target, dir), { recursive: true });
cpSync(join(root, "shared/src"), join(target, "shared/src"), { recursive: true });
cpSync(join(root, "frontend/.env.example"), join(target, ".env.example"));
cpSync(join(root, ".npmrc"), join(target, ".npmrc"));
write("shared/package.json", json({ private: true, type: "module" }));

write(
  "next.config.ts",
  rewrite("frontend/next.config.ts", [
    ['from "../shared/src/', 'from "./shared/src/'],
    ['root: resolve(process.cwd(), ".."),', "root: resolve(process.cwd()),"],
  ]),
);
write(
  "src/app/globals.css",
  rewrite("frontend/src/app/globals.css", [['@source "../../../shared/src";', '@source "../../shared/src";']]),
);
write(
  "vitest.config.mts",
  rewrite("vitest.config.mts", [
    ['resolve("../shared/src")', 'resolve("shared/src")'],
    ["// npm runs each workspace script from the corresponding app directory.\n", ""],
  ]),
);
write(
  "eslint.config.mjs",
  rewrite("eslint.config.mjs", [['new URL("./frontend", import.meta.url)', 'new URL(".", import.meta.url)']]),
);
const tsconfig = readJson("frontend/tsconfig.json");
delete tsconfig.extends;
tsconfig.compilerOptions = {
  ...readJson("tsconfig.base.json").compilerOptions,
  ...tsconfig.compilerOptions,
  paths: { ...tsconfig.compilerOptions.paths, "@shared/*": ["./shared/src/*"] },
};
// Tests run under vitest (a devDependency); keep them out of the build's type check so a
// production-only install can build. The monorepo still type-checks them.
tsconfig.exclude = [...tsconfig.exclude, "tests", "vitest.config.mts"];
write("tsconfig.json", json(tsconfig));

// The build needs TypeScript, Tailwind and the type packages, so they are dependencies:
// a host that installs without devDependencies can still build.
const frontend = readJson("frontend/package.json");
const rootPackage = readJson("package.json");
const pick = (names) => Object.fromEntries(names.map((name) => [name, rootPackage.devDependencies[name]]));
const sorted = (value) => Object.fromEntries(Object.entries(value).sort());
write(
  "package.json",
  json({
    name: frontend.name,
    private: true,
    version: frontend.version,
    engines: rootPackage.engines,
    scripts: {
      dev: "next dev",
      build: "next build",
      "build:static": "next build",
      start: "next start",
      lint: "eslint .",
      test: "vitest run",
      typecheck: "tsc --noEmit",
      check: "npm run typecheck && npm run lint && npm test",
    },
    dependencies: sorted({
      ...frontend.dependencies,
      ...frontend.devDependencies,
      ...pick(["typescript", "@types/node"]),
    }),
    devDependencies: sorted(pick(["eslint", "eslint-config-next", "vite", "vitest"])),
  }),
);
write(
  ".gitignore",
  ["node_modules/", ".next/", "out/", ".env*", "!.env.example", "*.tsbuildinfo", "next-env.d.ts", ".DS_Store", ""].join(
    "\n",
  ),
);
write(
  "README.md",
  `# TeamFlow frontend

Generated from the TeamFlow monorepo with \`npm run export:frontend\`. Edit the code there
(\`frontend/src\`, \`shared/src\`) and export again; changes made only here are overwritten.

The TeamFlow API (backend) runs separately. Pick one way to host this app:

## A. Next.js app (recommended)

| Setting       | Value           |
| ------------- | --------------- |
| Build command | \`npm run build\` |
| Start command | \`npm start\`     |

Environment variable: \`API_ORIGIN\` = the backend's address, e.g. \`https://api.example.com\`.
The app forwards \`/api\` to it, so sign-in cookies stay on this site and no CORS setup is needed.
\`next start\` listens on the host's \`PORT\`.

## B. Static \`out\` folder

| Setting          | Value                  |
| ---------------- | ---------------------- |
| Build command    | \`npm run build:static\` |
| Output directory | \`out\`                  |

Then set the backend's address in \`out/config.json\` (\`apiOrigin\`), or give
\`NEXT_PUBLIC_API_ORIGIN\` at build time.
On the backend set \`APP_ORIGIN\` to this site's address; if the two are on different
domains (not just subdomains), also set \`COOKIE_SAME_SITE=none\` there.
`,
);
const lock = spawnSync("npm", ["install", "--package-lock-only", "--ignore-scripts", "--no-audit", "--no-fund"], {
  cwd: target,
  stdio: "inherit",
});
if (lock.status !== 0 || !existsSync(join(target, "package-lock.json")))
  throw Error("Could not create package-lock.json");
console.log("Frontend exported to " + target);
