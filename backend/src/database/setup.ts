import { MongoNetworkError, MongoServerError, MongoServerSelectionError, type Db } from "mongodb";
import { connectDB } from "../config/db.mjs";
import { ApiError } from "../http";

function authenticationFailed(error: unknown) {
  return (
    error instanceof MongoServerError && (error.code === 18 || /bad auth|authentication failed/i.test(error.message))
  );
}

// Driver errors may contain credentials. Only return safe messages to the app.
export function databaseError(error: unknown) {
  if (error instanceof ApiError) return error;
  if (authenticationFailed(error))
    return new ApiError(503, "MongoDB authentication failed. Check the database user and password in MONGO_URL.");
  if (error instanceof MongoServerError && error.code === 13)
    return new ApiError(503, "MongoDB access denied. Check database permissions.");
  // A dropped connection or slow network is usually temporary; the driver reconnects by itself.
  if (error instanceof MongoNetworkError || error instanceof MongoServerSelectionError)
    return new ApiError(
      503,
      "MongoDB connection lost. Retrying automatically; if it continues, check the internet connection and Atlas Network Access.",
    );
  return new ApiError(503, "MongoDB unavailable. Check MONGO_URL and network access.");
}

async function initialize() {
  if (!process.env.MONGO_URL?.trim()) throw new ApiError(503, "Set MONGO_URL in backend/.env.");
  const db = await connectDB();
  try {
    const hello = await db.command({ hello: 1 });
    if (!hello.setName && hello.msg !== "isdbgrid")
      throw new ApiError(503, "MongoDB transactions require Atlas or a replica set.");
    await db
      .collection<{ _id: string }>("tf_meta")
      .updateOne({ _id: "workspace" }, { $setOnInsert: { revision: 0, config: {} } }, { upsert: true });
    await Promise.all([
      db.collection("tf_users").createIndex({ email: 1 }, { unique: true }),
      db.collection("tf_sessions").createIndex({ expires: 1 }, { expireAfterSeconds: 0 }),
      db.collection("tf_sessions").createIndex({ userId: 1 }),
      db.collection("tf_sessions").createIndex({ "push.device": 1 }, { unique: true, sparse: true }),
      db.collection("tf_attempts").createIndex({ since: 1 }, { expireAfterSeconds: 86400 }),
    ]);
    return db;
  } catch (error) {
    await db.client.close();
    throw error;
  }
}

// Share the same pool and index setup across requests and background jobs.
let ready: Promise<Db> | undefined;
export function getDatabase() {
  return (ready ??= initialize().catch((error) => {
    if (!authenticationFailed(error)) ready = undefined;
    throw databaseError(error);
  }));
}
