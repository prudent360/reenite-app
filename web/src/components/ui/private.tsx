import type { ReactNode } from "react";

/** Customer details that admin privacy mode blurs (see lib/privacy.ts). */
export function Private({ children }: { children: ReactNode }) {
  return <span data-private>{children}</span>;
}
