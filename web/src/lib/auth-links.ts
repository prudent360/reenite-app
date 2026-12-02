/** "/register?next=/dashboard/..." when there's a same-site page to return to, otherwise the plain path. */
export function withNext(path: string, next: string | string[] | undefined): string {
  return typeof next === "string" && next.startsWith("/") && !next.startsWith("//") ? `${path}?${new URLSearchParams({ next })}` : path;
}
