// Read counts directly from MongoDB, independent of browser state and API caches.
import { connectDB } from "../config/db.mjs";

const local = process.argv.includes("--local");
const url = local ? "mongodb://127.0.0.1:27019/teamflow?replicaSet=tf_local" : process.env.MONGO_URL?.trim();

async function check() {
  if (!url) {
    console.error("Set MONGO_URL in backend/.env first.");
    process.exitCode = 1;
    return;
  }

  let db;
  try {
    db = await connectDB(url);
    await db.command({ ping: 1 });
    const counts = {};
    for (const name of ["tf_users", "tf_tasks", "tf_notes", "tf_files"]) {
      counts[name] = await db.collection(name).countDocuments();
    }
    const meta = await db.collection("tf_meta").findOne({ _id: "workspace" }, { projection: { revision: 1 } });
    console.log(local ? "Local test workspace" : "Configured MONGO_URL", {
      database: db.databaseName,
      revision: meta?.revision ?? 0,
      ...counts,
    });
  } catch (error) {
    // Driver errors can include a URI. Report only safe, actionable categories.
    if (error.code === 18 || /bad auth|authentication failed/i.test(error.message))
      console.error("MongoDB authentication failed. Check your database username and password in backend/.env.");
    else if (error.code === 13) console.error("MongoDB user lacks read permissions.");
    else if (local) console.error("Start the local workspace with npm run start:mongo:local first.");
    else console.error("Cannot reach MongoDB. Check MONGO_URL, the cluster and network access.");
    process.exitCode = 1;
  } finally {
    await db?.client.close();
  }
}

await check();
