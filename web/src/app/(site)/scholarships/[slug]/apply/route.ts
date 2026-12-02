import { NextResponse } from "next/server";
import { getOptionalUser } from "@/lib/session";

/**
 * "Apply now". Applying happens in the customer dashboard, so people sign in (or create an
 * account) first and come straight back to their application.
 */
export async function GET(request: Request, { params }: RouteContext<"/scholarships/[slug]/apply">) {
  const { slug } = await params;
  const application = `/dashboard/scholarships/${encodeURIComponent(slug)}`;
  const user = await getOptionalUser();

  const target = !user ? `/register?${new URLSearchParams({ next: application })}` : user.type === "staff" ? "/admin/scholarships" : application;
  return NextResponse.redirect(new URL(target, request.url));
}
