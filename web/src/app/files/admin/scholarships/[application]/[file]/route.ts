import { proxyFile } from "@/lib/proxy-file";

/** An applicant's uploaded file, for staff with scholarships.manage (enforced by the API). */
export async function GET(_request: Request, { params }: RouteContext<"/files/admin/scholarships/[application]/[file]">) {
  const { application, file } = await params;
  return proxyFile(`/admin/scholarships/applications/${encodeURIComponent(application)}/files/${encodeURIComponent(file)}`);
}
