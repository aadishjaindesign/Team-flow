import { config } from "../config";
import { transaction } from "../database/transaction";
import { actorId } from "../auth";
import { subscribe } from "../live";

export async function GET(request: Request) {
  await transaction((c) => actorId(c, request));
  const encoder = new TextEncoder();
  let cleanup: () => void;
  const stream = new ReadableStream({
    start(controller) {
      let closed = false;
      // Writing to a stream the browser already closed throws; stop quietly instead.
      const write = (text: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(text));
        } catch {
          cleanup();
        }
      };
      const send = (revision: number) => write("data: " + revision + "\n\n");
      const unsubscribe = subscribe(send);
      // A named event (not an SSE comment) so the browser can detect a silent, dead connection.
      const heartbeat = setInterval(() => write("event: ping\ndata: \n\n"), config.heartbeatMs);
      cleanup = () => {
        if (closed) return;
        closed = true;
        unsubscribe();
        clearInterval(heartbeat);
        request.signal.removeEventListener("abort", cleanup);
      };
      request.signal.addEventListener("abort", cleanup, { once: true });
      write("retry: 2000\n\n");
      send(0);
    },
    cancel() {
      cleanup();
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
      "Content-Encoding": "identity",
    },
  });
}
