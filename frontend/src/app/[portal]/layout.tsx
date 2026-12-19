export const dynamicParams = false;

export function generateStaticParams() {
  return [{ portal: "admin" }, { portal: "employee" }];
}

export default function PortalLayout({ children }: { children: React.ReactNode }) {
  return children;
}
