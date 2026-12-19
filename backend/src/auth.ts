import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { parse, serialize } from "cookie";
import { errors, jwtVerify, SignJWT } from "jose";
import { apiBase, type Portal } from "@shared/portal";
import { config } from "./config";
import type { Store } from "./database/transaction";
import { ApiError } from "./http";

const derive = promisify(scrypt);
export const token = () => randomBytes(32).toString("hex");
export const digest = (raw: string) => createHash("sha256").update(raw).digest("hex");
export function requestPortal(request: Request): Portal {
  return new URL(request.url).pathname.startsWith(apiBase("admin") + "/") ? "admin" : "employee";
}
const cookie = (portal: Portal) => `teamflow_${portal}_session`;
const issuer = "teamflow";
const audience = "teamflow-api";
const readToken = (request: Request) =>
  parse(request.headers.get("cookie") ?? "")[cookie(requestPortal(request))] ?? "";
export const sessionHash = (request: Request) => digest(readToken(request));

function signingKey() {
  const key = new TextEncoder().encode(process.env.JWT_SECRET?.trim());
  if (key.length < 32) throw new ApiError(503, "Set a strong JWT_SECRET in the backend environment.");
  return key;
}

export function issueSession(userId: string, expires: Date, portal: Portal) {
  return new SignJWT({ portal })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuer(issuer)
    .setAudience(audience)
    .setSubject(userId)
    .setJti(token())
    .setIssuedAt()
    .setExpirationTime(Math.floor(expires.getTime() / 1000))
    .sign(signingKey());
}

export async function passwordHash(password: string, salt = token()) {
  const key = (await derive(password, salt, 64)) as Buffer;
  return salt + "." + key.toString("hex");
}

export async function verify(password: string, stored?: string) {
  const hash = await passwordHash(password, stored?.split(".")[0]);
  return !!stored && timingSafeEqual(Buffer.from(hash), Buffer.from(stored));
}

export async function actorId(client: Store, request: Request) {
  const raw = readToken(request);
  const unauthorized = new ApiError(401, "Please sign in again.");
  if (!raw) throw unauthorized;
  try {
    const { payload } = await jwtVerify(raw, signingKey(), {
      algorithms: ["HS256"],
      issuer,
      audience,
      typ: "JWT",
      requiredClaims: ["sub", "exp", "iat", "jti"],
    });
    if (payload.portal !== requestPortal(request)) throw unauthorized;
    // The database also enforces logout, disabled accounts and immediate revocation.
    const id = await client.actor(digest(raw));
    if (!id || id !== payload.sub) throw unauthorized;
    return id;
  } catch (error) {
    if (error instanceof errors.JOSEError) throw unauthorized;
    throw error;
  }
}

export function sessionResponse(portal: Portal, session = "") {
  const value = serialize(cookie(portal), session, {
    httpOnly: true,
    sameSite: config.sameSite,
    secure: config.sameSite === "none" || config.origins[0].startsWith("https:"),
    path: "/",
    maxAge: session ? config.sessionDays * 86400 : 0,
  });
  return Response.json({ ok: true }, { headers: { "Set-Cookie": value, "Cache-Control": "no-store" } });
}
