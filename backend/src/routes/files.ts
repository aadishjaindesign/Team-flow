import { MAX_FILE_BYTES, MAX_FILE_MB } from "@shared/config/limits";
import { transaction } from "../database/transaction";
import { actorId, token } from "../auth";
import { allow, ApiError, checkOrigin, json } from "../http";
import { attached, project } from "../view";

export async function POST(request: Request) {
  checkOrigin(request);
  const actor = await transaction((c) => actorId(c, request));
  const file = (await request.formData()).get("file");
  if (!(file instanceof File) || !file.size || file.size > MAX_FILE_BYTES)
    throw new ApiError(400, `Choose a file up to ${MAX_FILE_MB} MB.`);
  const id = token();
  const mime = file.type || "application/octet-stream";
  const downloadUrl = "/api/files?id=" + id;
  const metadata = {
    id,
    name: file.name.slice(0, 250),
    mime,
    size: file.size,
    uploadedAt: new Date().toISOString(),
    uploadedBy: actor,
    downloadUrl,
    dataUrl: /^image\/(png|jpeg|webp|gif|avif)$/.test(mime) ? downloadUrl + "&preview=1" : undefined,
  };
  const contents = Buffer.from(await file.arrayBuffer());
  await transaction((c) => c.saveUpload(id, actor, metadata, contents));
  return json(metadata);
}

export function GET(request: Request) {
  return transaction(async (c) => {
    const actor = await actorId(c, request);
    const id = new URL(request.url).searchParams.get("id");
    const { state } = await c.load();
    const file = id ? await c.upload(id) : undefined;
    // The uploader sees a new file at once, before the task or query that uses it is saved.
    allow(id && (attached(project(state, actor), id) || file?.metadata.uploadedBy === actor));
    if (!file) throw new ApiError(404, "File unavailable.");
    const inline = file.metadata.dataUrl && new URL(request.url).searchParams.get("preview") === "1";
    return new Response(new Uint8Array(file.content), {
      headers: {
        "Content-Type": inline ? file.metadata.mime : "application/octet-stream",
        "Content-Disposition": inline
          ? "inline"
          : "attachment; filename*=UTF-8''" + encodeURIComponent(file.metadata.name),
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
        "Content-Security-Policy": "default-src 'none'; sandbox",
      },
    });
  });
}
