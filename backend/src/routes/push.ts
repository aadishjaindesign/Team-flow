import { z } from "zod";
import { transaction } from "../database/transaction";
import { actorId, digest, requestPortal, sessionHash } from "../auth";
import { sendPush, supportedEndpoint, vapid } from "../notifications";
import { allow, ApiError, json, readBody } from "../http";

const input = z.object({
  endpoint: z.string().max(2048).refine(supportedEndpoint),
  keys: z.object({ auth: z.string().regex(/^[\w-]{22}$/), p256dh: z.string().regex(/^[\w-]{87}$/) }),
});

export function GET(request: Request) {
  return transaction(async (c) => {
    await actorId(c, request);
    const key = vapid()?.publicKey;
    if (!key) return json({ enabled: false });
    const push = await c.sessionPush(sessionHash(request));
    return json({ key, enabled: !!push, device: push?.device });
  });
}

export async function POST(request: Request) {
  const body = z
    .union([
      z.strictObject({ action: z.literal("test") }),
      z.strictObject({ subscription: input.nullable(), userId: z.string().optional() }),
    ])
    .parse(await readBody(request));
  const hash = sessionHash(request);
  const portal = requestPortal(request);
  const details = vapid();
  if ("action" in body) {
    const target = await transaction(async (c) => {
      const userId = await actorId(c, request);
      const device = await c.sessionPush(hash);
      allow(device, "Turn on push notifications on this device first.");
      const count = await c.countAttempt(digest("test-push:" + userId), new Date(Date.now() - 60000));
      if (count > 3) throw new ApiError(429, "Please wait a minute before testing again.");
      return device;
    });
    allow(details, "Check the VAPID keys and contact.");
    await sendPush(
      target,
      { title: "TeamFlow", body: "Test notification from TeamFlow.", portal, tag: "test" },
      details,
    );
    return json({ ok: true });
  }
  return transaction(async (c) => {
    const actor = await actorId(c, request);
    allow(body.userId === undefined || actor === body.userId, "Your sign-in changed. Reload TeamFlow.");
    const { subscription } = body;
    if (subscription) allow(details, "Check the VAPID keys and contact.");
    const previous = !subscription && (await c.sessionPush(hash));
    await c.setPush(
      hash,
      subscription ? { device: digest(portal + ":" + subscription.endpoint), subscription } : undefined,
    );
    // The two sign-ins can share one browser subscription.
    const unsubscribe = previous && !(await c.hasPushEndpoint(previous.subscription.endpoint));
    return json({ enabled: !!body.subscription, unsubscribe: !!unsubscribe });
  });
}
