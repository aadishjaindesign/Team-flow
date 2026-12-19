import { describe, expect, it, vi } from "vitest";
import { app } from "../src/app";
import { config } from "../src/config";
import { MIN_PASSWORD_LENGTH } from "@shared/config/limits";
import { WORKSPACE_IDS } from "@shared/config/organization";
import { envelope } from "../src/schema";

const headers = { "X-TeamFlow": "1", "Content-Type": "application/json" };

describe("Standalone API", () => {
  it("requires MONGO_URL and never returns connection credentials on failure", async () => {
    try {
      for (const url of ["", "invalid://user:private-value@host"]) {
        vi.stubEnv("MONGO_URL", url);
        const response = await app.request("/api/health");
        expect(response.status).toBe(503);
        const data = await response.json();
        expect(data).toMatchObject({ ok: false, database: "mongodb" });
        expect(data.error).toContain("MONGO_URL");
        expect(data.error).not.toContain("private-value");
      }
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("requires a password and rejects roles and access grants on public employee requests", async () => {
    const details = {
      action: "requestRegistration",
      name: "Applicant",
      email: "applicant@example.test",
      password: "registration-test-1",
    };
    for (const field of [
      { role: "super_admin" },
      { access: ["directory"] },
      { password: undefined },
      { password: "short" },
      { password: " ".repeat(12) },
      { password: "onlyletterspass" },
      { name: "12" },
      { name: "<b>Applicant</b>" },
      { hasPassword: true },
      { email: "invalid" },
    ]) {
      const response = await app.request("/api/session", {
        method: "POST",
        headers: { ...headers, Origin: config.origins[0] },
        body: JSON.stringify({ ...details, ...field }),
      });
      expect(response.status).toBe(400);
    }
  });
  it("rejects unconfigured origins before touching the database", async () => {
    const response = await app.request("/api/session", {
      method: "POST",
      headers: { ...headers, Origin: "https://unrelated.example" },
      body: "{}",
    });
    expect(response.status).toBe(403);
  });
  it("uses the shared minimum password length", async () => {
    const response = await app.request("/api/session", {
      method: "POST",
      headers: { ...headers, Origin: config.origins[0] },
      body: JSON.stringify({
        action: "setup",
        name: "Team Owner",
        email: "owner@example.test",
        password: "a".repeat(MIN_PASSWORD_LENGTH - 1),
      }),
    });
    expect(response.status).toBe(400);
  });
  it("validates workspaces against organization config", () => {
    const op = { id: "one", actor: "user", name: "createTask", args: [], revision: 1 };
    for (const workspace of WORKSPACE_IDS) expect(envelope.safeParse({ ...op, workspace }).success).toBe(true);
    expect(envelope.safeParse({ ...op, workspace: "unknown" }).success).toBe(false);
  });
});
