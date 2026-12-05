import type { Invoice } from "@/lib/types";
import { formatDate, formatNaira } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { InvoiceStatusBadge } from "./status-badges";

/** The invoice itself: number, dates, line items and totals. Shared by customer and admin views. */
export function InvoiceDocument({ invoice }: { invoice: Invoice }) {
  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border bg-navy-900 px-4 py-5 text-white sm:px-6 dark:bg-navy-800">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-navy-200">Invoice</p>
          <p className="mt-1 break-all font-display text-2xl font-extrabold">{invoice.number}</p>
        </div>
        <div className="text-sm text-navy-100 sm:text-right">
          <p>Issued {formatDate(invoice.created_at)}</p>
          {invoice.due_at && <p>Due {formatDate(invoice.due_at)}</p>}
          <div className="mt-2">
            <InvoiceStatusBadge invoice={invoice} />
          </div>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-xs font-semibold uppercase tracking-wider text-muted">
            <tr className="border-b border-border">
              <th className="px-4 py-3 sm:px-6">Description</th>
              <th className="px-3 py-3 text-right">Qty</th>
              <th className="hidden px-3 py-3 text-right sm:table-cell">Price</th>
              <th className="px-4 py-3 text-right sm:px-6">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {invoice.items?.map((item) => (
              <tr key={item.id}>
                <td className="px-4 py-3.5 font-medium text-foreground sm:px-6">
                  {item.description}
                  {item.quantity > 1 && <span className="mt-0.5 block text-xs font-normal text-muted sm:hidden">{formatNaira(item.unit_amount)} each</span>}
                </td>
                <td className="px-3 py-3.5 text-right text-muted">{item.quantity}</td>
                <td className="hidden px-3 py-3.5 text-right text-muted sm:table-cell">{formatNaira(item.unit_amount)}</td>
                <td className="whitespace-nowrap px-4 py-3.5 text-right font-semibold text-foreground sm:px-6">{formatNaira(item.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <dl className="ml-auto max-w-xs space-y-2 border-t border-border px-4 py-5 text-sm sm:px-6">
        {invoice.coupon_code && (
          <>
            <div className="flex justify-between">
              <dt className="text-muted">Before discount</dt>
              <dd className="text-foreground">{formatNaira(invoice.total + invoice.coupon_discount)}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">
                Code <span className="font-mono font-semibold text-foreground">{invoice.coupon_code}</span>
              </dt>
              <dd className="font-semibold text-success">−{formatNaira(invoice.coupon_discount)}</dd>
            </div>
          </>
        )}
        <div className="flex justify-between">
          <dt className="text-muted">Total</dt>
          <dd className="font-semibold text-foreground">{formatNaira(invoice.total)}</dd>
        </div>
        {invoice.amount_paid > 0 && (
          <div className="flex justify-between">
            <dt className="text-muted">Paid</dt>
            <dd className="font-semibold text-success">−{formatNaira(invoice.amount_paid)}</dd>
          </div>
        )}
        {invoice.amount_refunded > 0 && (
          <div className="flex justify-between">
            <dt className="text-muted">Refunded</dt>
            <dd className="font-semibold text-foreground">{formatNaira(invoice.amount_refunded)}</dd>
          </div>
        )}
        <div className="flex justify-between border-t border-border pt-2">
          <dt className="font-semibold text-foreground">Balance due</dt>
          <dd className="font-display text-xl font-extrabold text-foreground">{formatNaira(invoice.status === "void" ? 0 : invoice.balance)}</dd>
        </div>
      </dl>
      {invoice.notes && <p className="whitespace-pre-line border-t border-border px-4 py-4 text-sm text-muted sm:px-6">{invoice.notes}</p>}
    </Card>
  );
}
