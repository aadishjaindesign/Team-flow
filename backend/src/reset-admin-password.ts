import { stdin, stdout } from "node:process";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { z } from "zod";
import { PASSWORD_HINT, passwordProblem } from "@shared/validation";
import { digest, passwordHash } from "./auth";
import { connectDB } from "./config/db.mjs";
import { accountStore } from "./database/accounts";

async function prompt() {
  let hidden = false;
  const output = new Writable({
    write(chunk, _encoding, done) {
      if (!hidden) stdout.write(chunk);
      done();
    },
  });
  const terminal = createInterface({ input: stdin, output, terminal: true, historySize: 0 });
  const stop = new AbortController();
  terminal.on("SIGINT", () => stop.abort());
  terminal.on("close", () => stop.abort());
  const ask = (label: string) => terminal.question(label, { signal: stop.signal });
  try {
    console.log("Reset the Super Admin password for the configured MongoDB workspace.");
    console.log("A successful reset signs this admin out on all devices. Press Ctrl+C to cancel.");
    const email = (await ask("Super Admin email > ")).trim().toLowerCase();
    if (!z.email().max(254).safeParse(email).success) throw new Error("Enter a valid Super Admin email.");
    console.log(PASSWORD_HINT);
    hidden = true;
    stdout.write("New password (hidden) > ");
    const password = await ask("");
    const problem = passwordProblem(password);
    if (problem) throw new Error(problem);
    stdout.write("\nConfirm new password (hidden) > ");
    if (password !== (await ask(""))) throw new Error("Passwords do not match.");
    return { email, password };
  } finally {
    terminal.close();
    if (hidden) stdout.write("\n");
  }
}

async function reset(email: string, password: string) {
  const hash = await passwordHash(password);
  const db = await connectDB();
  try {
    return await db.client.withSession((session) =>
      session.withTransaction(() => accountStore(db, session).resetAdminPassword(email, hash, digest(email)), {
        writeConcern: { w: "majority" },
      }),
    );
  } finally {
    await db.client.close();
  }
}

async function main() {
  if (!stdin.isTTY || !stdout.isTTY || process.argv.length !== 2) {
    console.error("Use an interactive terminal without arguments.");
    process.exitCode = 1;
    return;
  }
  let input;
  try {
    input = await prompt();
  } catch (error) {
    console.error(error instanceof Error && error.name !== "AbortError" ? error.message : "Cancelled.");
    process.exitCode = 1;
    return;
  }
  try {
    if (!(await reset(input.email, input.password))) {
      console.error("No active Super Admin login matched that email. Nothing changed.");
      process.exitCode = 1;
      return;
    }
    console.log("Password updated. Sign in at /admin/login with the new password.");
  } catch {
    // A driver error may include connection details.
    console.error("Could not complete the reset. Check MONGO_URL and MongoDB transaction access.");
    process.exitCode = 1;
  }
}

await main();
