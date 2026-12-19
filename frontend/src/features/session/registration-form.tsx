"use client";

import Link from "next/link";
import { useState } from "react";
import { MIN_PASSWORD_LENGTH } from "@shared/config/limits";
import { MAX_NAME_LENGTH, PASSWORD_HINT, nameProblem, passwordProblem } from "@shared/validation";
import { api, errorText } from "@/api/client";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { ArrowRightIcon as ArrowRight } from "@phosphor-icons/react/dist/icons/ArrowRight";
import { CheckCircle2 } from "@/components/ui/icons";

export function RegistrationForm() {
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <div className="mt-7 space-y-5">
      {sent ? (
        <div role="status" className="space-y-2">
          <CheckCircle2 className="size-9 text-success" />
          <h1 className="text-2xl font-semibold tracking-tight">Request submitted</h1>
          <p className="text-sm text-fg-2">
            Please wait for your Super Admin to approve your request. After approval, sign in with your work email and
            the password you chose.
          </p>
        </div>
      ) : (
        <form
          className="flex flex-col gap-4"
          onSubmit={async (event) => {
            event.preventDefault();
            if (busy) return;
            const fields = new FormData(event.currentTarget);
            const problem =
              nameProblem(String(fields.get("name") ?? "")) || passwordProblem(String(fields.get("password") ?? ""));
            if (problem) {
              setError(problem);
              return;
            }
            if (fields.get("password") !== fields.get("confirmPassword")) {
              setError("Passwords do not match.");
              return;
            }
            setBusy(true);
            setError("");
            try {
              await api.post("/session", {
                action: "requestRegistration",
                name: fields.get("name"),
                email: fields.get("email"),
                password: fields.get("password"),
              });
              setSent(true);
            } catch (err) {
              setError(errorText(err));
            } finally {
              setBusy(false);
            }
          }}
        >
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Employee registration</h1>
            <p className="mt-1 text-sm text-fg-2">
              Choose a password now. You can sign in once your Super Admin approves your request.
            </p>
          </div>
          <Field label="Full name" htmlFor="name">
            <Input id="name" name="name" autoComplete="name" minLength={2} maxLength={MAX_NAME_LENGTH} required />
          </Field>
          <Field label="Work email" htmlFor="email">
            <Input id="email" name="email" type="email" autoComplete="email" maxLength={254} required />
          </Field>
          <Field label="Password" htmlFor="password" hint={PASSWORD_HINT}>
            <Input
              id="password"
              name="password"
              type="password"
              autoComplete="new-password"
              minLength={MIN_PASSWORD_LENGTH}
              maxLength={256}
              required
            />
          </Field>
          <Field label="Confirm password" htmlFor="confirmPassword">
            <Input
              id="confirmPassword"
              name="confirmPassword"
              type="password"
              autoComplete="new-password"
              minLength={MIN_PASSWORD_LENGTH}
              maxLength={256}
              required
            />
          </Field>
          {error && (
            <p role="alert" className="text-sm text-error">
              {error}
            </p>
          )}
          <Button type="submit" variant="primary" disabled={busy} className="mt-1 h-11">
            {busy ? "Sending…" : "Request access"} <ArrowRight />
          </Button>
        </form>
      )}
      {!sent && (
        <Link href="/employee/login" className="mt-4 block text-center text-sm font-medium text-brand">
          Already registered? Sign in
        </Link>
      )}
    </div>
  );
}
