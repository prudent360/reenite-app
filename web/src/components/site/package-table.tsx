import { Check, Minus } from "lucide-react";
import type { PackageFeature, SpacePackage } from "@/lib/types";
import { formatNaira } from "@/lib/utils";

/**
 * A space's packages side by side: price, length, then each comparison row with a tick, a dash or
 * short text (e.g. "5" social media clips). Set up in Admin, Workspace, on the space's page.
 */
export function PackageTable({ rows, packages, caption }: { rows: PackageFeature[]; packages: SpacePackage[]; caption?: string }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] border-collapse text-[15px]">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead>
          <tr className="border-b border-border">
            <th scope="col" className="py-4 pr-4 text-left font-semibold text-foreground">
              Features
            </th>
            {packages.map((item) => (
              <th key={item.id} scope="col" className="px-3 py-4 text-right font-semibold text-foreground">
                {item.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr className="border-b border-border">
            <th scope="row" className="py-4 pr-4 text-left font-normal text-foreground">
              Price
            </th>
            {packages.map((item) => (
              <td key={item.id} className="px-3 py-4 text-right font-semibold tabular-nums text-foreground">
                {formatNaira(item.price)}
              </td>
            ))}
          </tr>
          <tr className="border-b border-border">
            <th scope="row" className="py-4 pr-4 text-left font-normal text-foreground">
              Duration
            </th>
            {packages.map((item) => (
              <td key={item.id} className="px-3 py-4 text-right tabular-nums text-foreground">
                {item.duration_label}
              </td>
            ))}
          </tr>
          {rows.map((row) => (
            <tr key={row.key} className="border-b border-border last:border-0">
              <th scope="row" className="py-4 pr-4 text-left font-normal text-foreground">
                {row.label}
              </th>
              {packages.map((item) => {
                const value = item.features[row.key];
                return (
                  <td key={item.id} className="px-3 py-4 text-right text-foreground">
                    {value === true ? (
                      <Check className="ml-auto size-5 text-brand-500" strokeWidth={2.5} aria-label="Included" />
                    ) : typeof value === "string" && value !== "" ? (
                      <span className="font-semibold tabular-nums">{value}</span>
                    ) : (
                      <Minus className="ml-auto size-5 text-muted" aria-label="Not included" />
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
