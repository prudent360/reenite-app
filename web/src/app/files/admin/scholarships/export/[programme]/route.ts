import { proxyFile } from "@/lib/proxy-file";

/** The applications as a CSV, with the board's filters (status, track, search). */
export async function GET(request: Request, { params }: RouteContext<"/files/admin/scholarships/export/[programme]">) {
  const { programme } = await params;
  const allowed = new URLSearchParams();
  const query = new URL(request.url).searchParams;
  for (const key of ["status", "track", "search"]) {
    const value = query.get(key);
    if (value) allowed.set(key, value);
  }
  const suffix = allowed.size ? `?${allowed}` : "";
  return proxyFile(`/admin/scholarships/${encodeURIComponent(programme)}/applications/export${suffix}`);
}
