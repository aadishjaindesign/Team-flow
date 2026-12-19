import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { cors } from "hono/cors";
import { MAX_UPLOAD_BYTES } from "@shared/config/limits";
import { config } from "./config";
import { getDatabase, databaseError } from "./database/setup";
import { errorResponse, json } from "./http";
import * as session from "./routes/session";
import * as sync from "./routes/sync";
import * as events from "./routes/events";
import * as files from "./routes/files";
import * as push from "./routes/push";

export const app = new Hono().basePath("/api");
app.onError(errorResponse);
// The static (out) build may run on another address. Only APP_ORIGIN may call with cookies;
// every write still checks the origin and the X-TeamFlow header.
app.use(
  "*",
  cors({
    origin: (origin) => (config.origins.includes(origin) ? origin : null),
    credentials: true,
    allowMethods: ["GET", "POST", "OPTIONS"],
    allowHeaders: ["Content-Type", "X-TeamFlow"],
    maxAge: 600,
  }),
);
app.notFound(() => json({ error: "Unknown API route." }, 404));

const limit = (maxSize: number) =>
  bodyLimit({
    maxSize,
    onError: () => json({ error: "Request too large." }, 413),
  });
const jsonLimit = limit(config.maxJsonBytes);

app.get("/health", async () => {
  try {
    const db = await getDatabase();
    await db.command({ ping: 1 });
    return json({ ok: true, database: "mongodb" });
  } catch (error) {
    return json({ ok: false, database: "mongodb", error: databaseError(error).message }, 503);
  }
});
const routes = new Hono();
routes.post("/session", jsonLimit, (c) => session.POST(c.req.raw));
routes.get("/sync", (c) => sync.GET(c.req.raw));
routes.post("/sync", jsonLimit, (c) => sync.POST(c.req.raw));
routes.get("/events", (c) => events.GET(c.req.raw));
routes.get("/files", (c) => files.GET(c.req.raw));
routes.post("/files", limit(MAX_UPLOAD_BYTES), (c) => files.POST(c.req.raw));
routes.get("/push", (c) => push.GET(c.req.raw));
routes.post("/push", jsonLimit, (c) => push.POST(c.req.raw));
app.route("/admin", routes);
app.route("/", routes);
