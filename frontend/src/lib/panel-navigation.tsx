"use client";

import Link from "next/link";
import { useParams, usePathname, useRouter } from "next/navigation";
import type { ComponentProps } from "react";
import type { Portal } from "@shared/portal";

export function usePortal() {
  return useParams<{ portal: Portal }>().portal;
}

// Panel navigation uses local paths such as /tasks. Keep the current portal
// when following links, opening a new tab or navigating programmatically.
export function PanelLink({ href, ...props }: Omit<ComponentProps<typeof Link>, "href"> & { href: string }) {
  const portal = usePortal();
  return <Link {...props} href={`/${portal}${href}`} />;
}

export function usePanelPathname() {
  const portal = usePortal();
  return usePathname().slice(portal.length + 1);
}

export function usePanelRouter() {
  const portal = usePortal();
  const router = useRouter();
  return {
    push: (href: string, options?: Parameters<typeof router.push>[1]) => router.push(`/${portal}${href}`, options),
    replace: (href: string, options?: Parameters<typeof router.replace>[1]) =>
      router.replace(`/${portal}${href}`, options),
  };
}
