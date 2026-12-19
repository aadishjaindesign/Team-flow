import type { ClientSession, Db } from "mongodb";
import type { Attachment } from "@shared/types";

type Upload = { _id: string; owner: string; metadata: Attachment; content: Buffer };

export function fileStore(db: Db, session: ClientSession) {
  const options = { session };
  const files = db.collection<Upload>("tf_files");
  return {
    async saveUpload(id: string, owner: string, metadata: Attachment, content: Buffer) {
      await files.insertOne({ _id: id, owner, metadata, content }, options);
    },
    async upload(id: string) {
      return (await files.findOne({ _id: id }, options)) ?? undefined;
    },
    async metadata(id: string, owner: string) {
      return (await files.findOne({ _id: id, owner }, { session, projection: { metadata: 1 } }))?.metadata;
    },
  };
}
