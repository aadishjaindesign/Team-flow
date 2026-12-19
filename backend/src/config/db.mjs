import "../environment.mjs";
import { MongoClient } from "mongodb";

export async function connectDB(url = process.env.MONGO_URL?.trim()) {
  if (!url) throw new Error("Set MONGO_URL in backend/.env.");

  const client = new MongoClient(url, {
    serverSelectionTimeoutMS: 6000,
    ignoreUndefined: true,
    promoteBuffers: true,
  });
  await client.connect();

  // Use the database in the URI, or teamflow if the path is empty.
  const hasDatabase = /^mongodb(?:\+srv)?:\/\/[^/?]+\/[^?]+/.test(url);
  return client.db(hasDatabase ? undefined : "teamflow");
}
