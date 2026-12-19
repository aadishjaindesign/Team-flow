"use client";

import { redirect } from "next/navigation";
import { AuthForm } from "@/features/session/auth-form";
import { useSession } from "@/hooks/use-session";
import { usePortal } from "@/lib/panel-navigation";

export default function Login() {
  const portal = usePortal();
  const phase = useSession();
  if (phase === "loading") return <main className="grid min-h-dvh place-items-center">Checking sign-in…</main>;
  if (phase === "ready") redirect(`/${portal}/dashboard`);
  return <AuthForm employee={portal === "employee"} />;
}
