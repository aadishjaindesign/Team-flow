import { resolve } from "node:path";
import { defineConfig } from "vitest/config";

// npm runs each workspace script from the corresponding app directory.
export default defineConfig({
  resolve: { alias: { "@": resolve("src"), "@shared": resolve("../shared/src") } },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    env: { TZ: "Asia/Kolkata", MONGO_URL: "" },
  },
});
