"use client";

import { AdminDashboard } from "@/features/dashboard/admin-dashboard";
import { EmployeeDashboard } from "@/features/dashboard/employee-dashboard";
import { useCurrentUser } from "@/stores/app-store";

export default function DashboardPage() {
  const me = useCurrentUser();
  return me.role === "employee" ? <EmployeeDashboard /> : <AdminDashboard />;
}
