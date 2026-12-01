"use client";

import { useState } from "react";
import { Banknote } from "lucide-react";
import { recordInvoicePayment } from "@/lib/actions/finance";
import { Button } from "@/components/ui/button";
import { RecordPaymentForm } from "./record-payment-form";

/** "Record payment" on an unpaid invoice, for money staff have already received. */
export function RecordInvoicePayment({ invoiceId, balance }: { invoiceId: number; balance: number }) {
  const [open, setOpen] = useState(false);

  return open ? (
    <RecordPaymentForm amount={balance} submit={(form) => recordInvoicePayment(invoiceId, form)} onDone={() => setOpen(false)} onCancel={() => setOpen(false)} />
  ) : (
    <Button variant="outline" className="w-full" onClick={() => setOpen(true)}>
      <Banknote className="size-4" /> Record payment received
    </Button>
  );
}
