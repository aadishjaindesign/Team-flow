import { NextResponse, type NextRequest } from "next/server";
import { DEFAULT_API_PORT } from "@shared/config/network";

// Keep cookies, uploads and EventSource on the same browser origin.
export function proxy(request: NextRequest) {
  const target = new URL(process.env.API_ORIGIN || `http://127.0.0.1:${process.env.API_PORT || DEFAULT_API_PORT}`);
  target.pathname = request.nextUrl.pathname;
  target.search = request.nextUrl.search;
  return NextResponse.rewrite(target);
}

export const config = { matcher: "/api/:path*" };
