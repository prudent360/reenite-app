import { proxyFile } from "@/lib/proxy-file";

/** Every response to a form as a CSV spreadsheet. */
export async function GET(_request: Request, { params }: RouteContext<"/files/admin/forms/[id]/export">) {
  const { id } = await params;
  return proxyFile(`/admin/forms/${encodeURIComponent(id)}/responses/export`);
}
