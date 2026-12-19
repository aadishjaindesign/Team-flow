// Use a separate loopback-only app for manual checks when Atlas is unavailable.
// The normal dev and production commands still use the configured MONGO_URL.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { startReplica } from "./mongo-local.mjs";

const host = "127.0.0.1";
const replica = await startReplica(".teamflow/mongo-local", 27019, "tf_local");
const env = {
  ...process.env,
  NODE_ENV: "production",
  MONGO_URL: replica.url,
  APP_ORIGIN: "http://" + host + ":3100",
  API_ORIGIN: "http://" + host + ":4100",
  API_PORT: "4100",
  API_HOST: host,
  TEAMFLOW_SETUP_KEY: "",
};
const run = (...args) => spawn(process.execPath, args, { env, stdio: "inherit" });
const services = [
  replica.server,
  run("backend/dist/server.js"),
  run("node_modules/next/dist/bin/next", "start", "frontend", "-H", host, "-p", "3100"),
];
function stop() {
  for (const child of services) if (child.exitCode === null && !child.killed) child.kill("SIGTERM");
}
process.once("SIGINT", stop);
process.once("SIGTERM", stop);
console.log("Local MongoDB only. Open " + env.APP_ORIGIN + "/admin/login. Files stay in .teamflow/mongo-local.");
try {
  const [code] = await Promise.race(services.map((service) => once(service, "exit")));
  process.exitCode = code ?? 0;
} finally {
  stop();
}
