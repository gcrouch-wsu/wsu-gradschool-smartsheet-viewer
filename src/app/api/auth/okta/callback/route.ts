import { NextResponse } from "next/server";
import { OKTA_CALLBACK_PATH } from "@/lib/okta/config";
import { getPublicOrigin } from "@/lib/request-ip";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Legacy path — forward query string to the ITS-registered callback. */
export async function GET(request: Request) {
  const incoming = new URL(request.url);
  const publicBase = getPublicOrigin(request.headers) ?? incoming.origin;
  const dest = new URL(OKTA_CALLBACK_PATH, publicBase);
  dest.search = incoming.search;
  return NextResponse.redirect(dest);
}
