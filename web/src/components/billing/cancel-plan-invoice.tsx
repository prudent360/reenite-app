"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { cancelPlanInvoice } from "@/lib/actions/billing";
import { DotLoader } from "@/components/ui/loader";

/** "Don't want this any more?" on an unpaid pass or membership the customer started buying. */
export function CancelPlanInvoice({ invoiceId }: { invoiceId: number }) {
  const [pending, startTransition] = useTransition();

  function cancel() {
    if (!window.confirm("Cancel this purchase? The invoice will be cancelled and there'll be nothing to pay.")) return;
    startTransition(async () => {
      const result = await cancelPlanInvoice(invoiceId);
      if (result.ok) toast.success(result.message);
      else toast.error(result.message ?? "Couldn't cancel it.");
    });
  }

  return (
    <p className="text-center text-sm text-muted">
      Changed your mind?{" "}
      <button type="button" onClick={cancel} disabled={pending} className="font-semibold text-danger hover:underline disabled:opacity-60">
        {pending ? <DotLoader label="Cancelling" /> : "Cancel this purchase"}
      </button>
    </p>
  );
}
