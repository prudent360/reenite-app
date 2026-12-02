import { proxyFile } from "@/lib/proxy-file";

/** A file the applicant uploaded to their own scholarship application. */
export async function GET(_request: Request, { params }: RouteContext<"/files/scholarships/[slug]/[file]">) {
  const { slug, file } = await params;
  return proxyFile(`/my-scholarships/${encodeURIComponent(slug)}/files/${encodeURIComponent(file)}`);
}
