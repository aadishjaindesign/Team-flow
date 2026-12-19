import { serve } from "@hono/node-server";
import { config } from "./config";
import { app } from "./app";
import { startReminders } from "./live";

serve({ fetch: app.fetch, hostname: config.host, port: config.port }, ({ port }) => {
  startReminders();
  console.log(`TeamFlow API running at http://${config.host}:${port}/api/health`);
});
