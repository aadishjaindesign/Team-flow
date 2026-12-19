import { config } from "./config";
import { ZodError } from "zod";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export function allow(condition: unknown, message = "You don’t have permission for this action."): asserts condition {
  if (!condition) throw new ApiError(403, message);
}

export function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

export function errorResponse(err: Error) {
  if (err instanceof ApiError) return json({ error: err.message }, err.status);
  if (err instanceof ZodError) {
    // Rules written for people (name, password, dates) carry their own message.
    const custom = err.issues.find((issue) => issue.code === "custom" && issue.message !== "Invalid input");
    return json({ error: custom?.message ?? "Invalid details. Check the required fields." }, 400);
  }
  if (err instanceof SyntaxError) return json({ error: "Invalid details. Check the required fields." }, 400);
  console.error("TeamFlow request failed", err);
  return json({ error: "Server unavailable. Try again shortly." }, 500);
}

export function checkOrigin(request: Request) {
  const origin = request.headers.get("origin");
  allow(!origin || config.origins.includes(origin));
  allow(request.headers.get("x-teamflow") === "1");
}

export async function readBody(request: Request) {
  checkOrigin(request);
  allow(request.headers.get("content-type")?.startsWith("application/json"));
  const body = await request.text();
  // A null object property in a partial update clears its optional value.
  return JSON.parse(body, (key, value) => {
    if (["__proto__", "constructor", "prototype"].includes(key)) throw new ApiError(400, "Invalid field.");
    return value;
  });
}
