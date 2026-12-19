import { redirect } from "next/navigation";

// The static (out) build has no config redirects, so /admin needs its own page.
export default function AdminAccess() {
  redirect("/admin/login");
}
