"use client";
import { MIN_PASSWORD_LENGTH, INVITE_HOURS } from "@shared/config/limits";
import { MAX_NAME_LENGTH, PASSWORD_HINT, nameProblem, passwordProblem } from "@shared/validation";
import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowRightIcon } from "@phosphor-icons/react/dist/icons/ArrowRight";
import { Logo } from "@/components/shared/logo";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { api, errorText } from "@/api/client";
import { refresh, useConnection } from "@/stores/app-store";
import { RegistrationForm } from "./registration-form";

function watchInvite(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

function readInvite() {
  return new URLSearchParams(location.hash.slice(1)).get("invite");
}

export function AuthForm({ employee = false, registration = false }: { employee?: boolean; registration?: boolean }) {
  const { phase, keyRequired } = useConnection();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const inviteToken = useSyncExternalStore(watchInvite, readInvite, () => null);
  const invite = registration ? inviteToken : null;
  const setup = phase === "setup";
  const action = setup ? "setup" : invite ? "activate" : "login";
  const label = setup ? "Create Super Admin account" : invite ? "Activate account" : "Sign in";
  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <div className="w-full max-w-[430px] rounded-[24px] border border-line bg-surface p-6 shadow-pop sm:p-9">
        <Logo />
        {phase === "unavailable" ? (
          <div className="mt-6 space-y-4">
            <h1 className="text-xl font-medium">Workspace unavailable</h1>
            <p className="text-sm text-fg-2">Check your connection and the database service.</p>
            <Button onClick={() => refresh()}>Try again</Button>
          </div>
        ) : employee && setup ? (
          <div className="mt-6 space-y-3">
            <h1 className="text-xl font-medium">Workspace setup pending</h1>
            <p className="text-sm text-fg-2">
              Your Super Admin needs to set up the workspace before employees can sign in.
            </p>
            <a href="/admin/login" className="block text-sm font-medium text-brand">
              Set up Super Admin
            </a>
          </div>
        ) : registration && !invite ? (
          <RegistrationForm />
        ) : (
          <form
            className="mt-7 flex flex-col gap-4"
            onSubmit={async (e) => {
              e.preventDefault();
              if (busy) return;
              setBusy(true);
              setError("");
              const fields = new FormData(e.currentTarget);
              const problem =
                (setup && nameProblem(String(fields.get("name") ?? ""))) ||
                (action !== "login" && passwordProblem(String(fields.get("password") ?? "")));
              if (problem) {
                setError(problem);
                setBusy(false);
                return;
              }
              try {
                await api.post("/session", {
                  ...Object.fromEntries(fields),
                  action,
                  ...(invite && { invite }),
                });
                if (invite) {
                  // Discard the one-time token and load the newly activated session.
                  location.replace("/employee/dashboard");
                } else {
                  refresh();
                }
              } catch (e) {
                setError(errorText(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            <div className="mb-1">
              <h1 className="text-2xl font-semibold tracking-tight">
                {setup
                  ? "Set up your workspace"
                  : invite
                    ? "Employee registration"
                    : employee
                      ? "Employee sign in"
                      : "Super Admin sign in"}
              </h1>
              <p className="mt-1 text-sm text-fg-2">
                {setup
                  ? "Create your Super Admin login. You can then invite employees from Team Members."
                  : invite
                    ? "Use your invited email and choose a password."
                    : employee
                      ? "Sign in with your work email to continue."
                      : "Sign in with your Super Admin email and password."}
              </p>
            </div>
            {setup && (
              <>
                <Field label="Organisation name" htmlFor="organization">
                  <Input id="organization" name="organization" required maxLength={120} autoComplete="organization" />
                </Field>
                <Field label="Full name" htmlFor="name">
                  <Input id="name" name="name" required minLength={2} maxLength={MAX_NAME_LENGTH} autoComplete="name" />
                </Field>
              </>
            )}
            {setup && keyRequired && (
              <Field label="Server setup key" htmlFor="setupKey">
                <Input id="setupKey" name="key" type="password" required />
              </Field>
            )}
            <Field label="Work email" htmlFor="email">
              <Input
                id="email"
                type="email"
                name="email"
                required
                autoComplete="username"
                placeholder="you@company.com"
              />
            </Field>
            <Field label="Password" htmlFor="password" hint={action !== "login" ? PASSWORD_HINT : undefined}>
              <Input
                id="password"
                name="password"
                type="password"
                required
                minLength={action === "login" ? 1 : MIN_PASSWORD_LENGTH}
                maxLength={256}
                autoComplete={action === "login" ? "current-password" : "new-password"}
              />
            </Field>
            {error && (
              <p role="alert" className="text-sm text-error">
                {error}
              </p>
            )}
            <Button type="submit" variant="primary" disabled={busy} className="mt-1 h-11">
              {busy ? "Please wait…" : label} <ArrowRightIcon weight="bold" />
            </Button>
            {invite && (
              <p className="text-center text-xs text-fg-3">
                This link works once and expires after {INVITE_HOURS} hours.
              </p>
            )}
            {employee && !setup && !invite && (
              <Link href="/employee/register" className="text-center text-sm font-medium text-brand">
                New employee? Register here
              </Link>
            )}
            {!setup && (
              <a
                href={employee && !invite ? "/admin/login" : "/employee/login"}
                className="text-center text-sm font-medium text-fg-2"
              >
                {employee && !invite ? "Super Admin sign in" : "Employee sign in"}
              </a>
            )}
          </form>
        )}
      </div>
    </main>
  );
}
