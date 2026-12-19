import { MongoError, MongoServerError, type ClientSession, type Db } from "mongodb";
import { ApiError } from "../http";
import { accountStore } from "./accounts";
import { fileStore } from "./files";
import { databaseError, getDatabase } from "./setup";
import { workspaceStore } from "./workspace";

function store(db: Db, session: ClientSession) {
  return { ...workspaceStore(db, session), ...accountStore(db, session), ...fileStore(db, session) };
}

export type Store = ReturnType<typeof store>;

export async function transaction<T>(fn: (store: Store) => Promise<T>): Promise<T> {
  const db = await getDatabase();
  for (let attempt = 0; ; attempt++) {
    try {
      return await db.client.withSession((session) =>
        session.withTransaction(() => fn(store(db, session)), {
          readConcern: { level: "snapshot" },
          writeConcern: { w: "majority" },
        }),
      );
    } catch (error) {
      // Retry a concurrent insert once so a repeated action sees its committed result.
      if (error instanceof MongoServerError && error.code === 11000) {
        if (!attempt) continue;
        throw new ApiError(409, "This record already exists.");
      }
      if (error instanceof MongoError) throw databaseError(error);
      throw error;
    }
  }
}
