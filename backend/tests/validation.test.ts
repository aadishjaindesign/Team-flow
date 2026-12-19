import { describe, expect, it } from "vitest";
import { nameProblem, passwordProblem, phoneProblem, taskDatesProblem } from "@shared/validation";
import { envelope, validate } from "../src/schema";

describe("shared field rules", () => {
  it("accepts strong passwords and rejects weak or blank ones", () => {
    expect(passwordProblem("registration-test-1")).toBeUndefined();
    expect(passwordProblem("Teamflow2026")).toBeUndefined();
    expect(passwordProblem(" ".repeat(12))).toBeDefined();
    expect(passwordProblem("onlyletterspass")).toBeDefined();
    expect(passwordProblem("1234567890")).toBeDefined();
    expect(passwordProblem(" padded-pass-1")).toBeDefined();
    expect(passwordProblem("short1")).toBeDefined();
  });

  it("accepts real names in any script and rejects digits or markup", () => {
    for (const name of ["Isha Verma", "R. D'Souza-Jain", "आदिश जैन", "  Neha   Gupta "])
      expect(nameProblem(name)).toBeUndefined();
    for (const name of ["12", "a", "   ", "<b>x</b>", "Neha123", "-Neha"]) expect(nameProblem(name)).toBeDefined();
  });

  it("checks phone numbers", () => {
    for (const phone of ["+91 98765 43210", "(011) 2345-6789", "9876543210"])
      expect(phoneProblem(phone)).toBeUndefined();
    for (const phone of ["abc", "12345", "+91 98765 43210 12345", "98765x43210"])
      expect(phoneProblem(phone)).toBeDefined();
  });

  it("requires a task start before its deadline", () => {
    expect(taskDatesProblem("2027-01-01T10:00:00.000Z", "2027-01-02T10:00:00.000Z")).toBeUndefined();
    expect(taskDatesProblem(undefined, "2027-01-02T10:00:00.000Z")).toBeUndefined();
    expect(taskDatesProblem("2027-02-01T10:00:00.000Z", "2027-01-02T10:00:00.000Z")).toBeDefined();
  });
});

describe("command schemas", () => {
  const user = {
    name: "Isha Verma",
    title: "Designer",
    email: "isha@example.test",
    avatarColor: "blue",
    departmentId: "dep_web",
    role: "employee",
    workspaceIds: ["ws_jains"],
    managedDepartmentIds: [],
  };
  const op = (args: unknown[]) =>
    envelope.parse({ id: "op_1", actor: "u_1", name: "addUser", workspace: "all", revision: 1, args });

  it("accepts a valid employee and normalises spacing", () => {
    const [parsed] = validate(op([{ ...user, name: "  Isha   Verma ", phone: " +91 98765 43210 " }])) as [
      { name: string; phone: string },
    ];
    expect(parsed.name).toBe("Isha Verma");
    expect(parsed.phone).toBe("+91 98765 43210");
  });

  it("rejects bad phone numbers, names and oversized job titles", () => {
    for (const patch of [{ phone: "abc" }, { name: "12" }, { title: "x".repeat(121) }])
      expect(() => validate(op([{ ...user, ...patch }]))).toThrow();
  });

  it("caps task estimates at one year", () => {
    const task = {
      title: "Plan",
      assigneeIds: ["u_1"],
      dueAt: "2027-01-01T10:00:00.000Z",
      priority: "medium",
      estimateMinutes: 1e12,
    };
    const create = envelope.parse({
      id: "op_2",
      actor: "u_1",
      name: "createTask",
      workspace: "all",
      revision: 1,
      args: [task],
    });
    expect(() => validate(create)).toThrow();
  });
});
