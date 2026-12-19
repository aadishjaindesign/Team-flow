import "./environment.mjs";
import { DEFAULT_API_PORT, LOCAL_APP_ORIGINS } from "@shared/config/network";

const origins = process.env.APP_ORIGIN ? [new URL(process.env.APP_ORIGIN).origin] : LOCAL_APP_ORIGINS;
// "none" lets a static app on a different site (another domain) sign in. Needs HTTPS.
const sameSite: "none" | "lax" = process.env.COOKIE_SAME_SITE?.trim().toLowerCase() === "none" ? "none" : "lax";

export const config = {
  // Hosting panels (e.g. Hostinger Node.js apps) assign PORT and proxy to it from outside localhost.
  host: process.env.API_HOST || (process.env.PORT ? "0.0.0.0" : "127.0.0.1"),
  port: Number(process.env.API_PORT || process.env.PORT || DEFAULT_API_PORT),
  origins,
  sameSite,
  localOnly: origins.every((url) => ["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname)),
  setupKey: process.env.TEAMFLOW_SETUP_KEY,
  sessionDays: 14,
  loginWindowMinutes: 10,
  maxLoginAttempts: 10,
  maxJsonBytes: 1_000_000,
  reminderIntervalMs: 10_000,
  heartbeatMs: 10_000,
};
