"use client";

import { AdminInbox } from "@/features/help-desk/admin-inbox";
import { EmployeeHelpDesk } from "@/features/help-desk/employee-queries";
import { isSuperAdmin } from "@shared/permissions";
import { useCurrentUser } from "@/stores/app-store";

/**
 * Super Admin → confidential three-panel inbox.
 * Everyone else (including managers) → only their own queries and items explicitly shared with them.
 */
export default function HelpDeskPage() {
  const me = useCurrentUser();
  return isSuperAdmin(me) ? <AdminInbox /> : <EmployeeHelpDesk />;
}
