// Explicit local-only launch for development and browser tests. Never reads
// connection details from .env and only initiates the mongod we just spawned.
import { spawn } from "node:child_process";
import { mkdirSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { MongoClient } from "mongodb";

export async function startReplica(directory, port, name) {
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const path = realpathSync(directory);
  const address = "127.0.0.1:" + port;
  const url = "mongodb://" + address + "/teamflow?replicaSet=" + name;
  const server = spawn(
    "mongod",
    [
      "--dbpath",
      path,
      "--port",
      String(port),
      "--bind_ip",
      "127.0.0.1",
      "--replSet",
      name,
      "--logpath",
      join(path, "mongod.log"),
      "--logappend",
      "--nounixsocket",
      "--wiredTigerCacheSizeGB",
      "0.25",
    ],
    { stdio: "inherit" },
  );
  let failure;
  server.once("error", (err) => {
    failure = err;
  });
  const direct = new MongoClient("mongodb://" + address + "/?directConnection=true", {
    serverSelectionTimeoutMS: 8000,
    connectTimeoutMS: 500,
  });
  try {
    await direct.connect();
    const admin = direct.db("admin");
    const { parsed, argv } = await admin.command({ getCmdLineOpts: 1 });
    const status = await admin.command({ serverStatus: 1 });
    if (status.pid !== server.pid || parsed.storage.dbPath !== path || !argv.includes(name))
      throw Error("This port already belongs to a different MongoDB process.");
    const hello = await admin.command({ hello: 1 });
    if (!hello.setName && hello.isreplicaset)
      await admin.command({ replSetInitiate: { _id: name, members: [{ _id: 0, host: address }] } });
    for (let i = 0; i < 60; i++) {
      if (failure) throw failure;
      if (server.exitCode !== null) throw Error("Local mongod stopped. See " + join(path, "mongod.log"));
      const ready = await admin.command({ hello: 1 });
      if (ready.setName === name && ready.isWritablePrimary) return { url, server };
      await delay(200);
    }
    throw Error("Local MongoDB did not become ready.");
  } catch (error) {
    server.kill("SIGTERM");
    throw failure ?? error;
  } finally {
    await direct.close();
  }
}
