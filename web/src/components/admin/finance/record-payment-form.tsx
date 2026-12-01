"use client";

import { useState, useTransition } from "react";
import { Banknote, CreditCard, Landmark } from "lucide-react";
import { toast } from "sonner";
import type { FormState } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { DotLoader } from "@/components/ui/loader";
import { TextField } from "@/components/ui/form";
import { OptionalReceipt } from "@/components/billing/optional-receipt";
import { cn, formatNaira } from "@/lib/utils";

type Method = "bank_transfer" | "cash" | "pos";

const METHODS: { key: Method; label: string; icon: typeof Landmark }[] = [
  { key: "bank_transfer", label: "Bank transfer", icon: Landmark },
  { key: "cash", label: "Cash", icon: Banknote },
  { key: "pos", label: "POS", icon: CreditCard },
];

/**
 * Staff record money they've already received: a transfer they can see in the account, or cash or
 * POS at the desk. The receipt is optional. `submit` gets the form as multipart data.
 */
export function RecordPaymentForm({ amount, submit, onDone, onCancel }: { amount: number; submit: (form: FormData) => Promise<FormState>; onDone?: () => void; onCancel?: () => void }) {
  const today = new Date().toISOString().slice(0, 10);
  const [method, setMethod] = useState<Method>("bank_transfer");
  const [senderName, setSenderName] = useState("");
  const [transferredOn, setTransferredOn] = useState(today);
  const [note, setNote] = useState("");
  const [receipt, setReceipt] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [pending, startTransition] = useTransition();

  function save() {
    const label = method === "bank_transfer" ? "a bank transfer" : method === "cash" ? "cash" : "a POS payment";
    if (!window.confirm(`Record ${formatNaira(amount)} received by ${label}? Only do this once you have the money. The customer is emailed a receipt.`)) return;

    const form = new FormData();
    form.set("method", method);
    if (note.trim()) form.set("note", note.trim());
    if (method === "bank_transfer") {
      if (senderName.trim()) form.set("sender_name", senderName.trim());
      form.set("transferred_on", transferredOn);
    }
    if (receipt) form.set("proof", receipt, receipt.name);

    startTransition(async () => {
      const result = await submit(form);
      setErrors(result.errors ?? {});
      if (result.ok) {
        toast.success(result.message);
        onDone?.();
      } else {
        toast.error(result.message ?? Object.values(result.errors ?? {})[0]?.[0] ?? "Couldn't record the payment.");
      }
    });
  }

  return (
    <div className="space-y-4 rounded-xl border border-border p-4">
      <fieldset>
        <legend className="text-sm font-medium text-foreground">How was {formatNaira(amount)} paid?</legend>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {METHODS.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setMethod(item.key)}
              aria-pressed={method === item.key}
              className={cn(
                "flex flex-col items-center gap-1.5 rounded-xl border p-3 text-sm font-medium transition",
                method === item.key ? "border-brand-500 bg-brand-50/60 text-foreground" : "border-border text-muted hover:border-brand-500",
              )}
            >
              <item.icon className="size-5" /> {item.label}
            </button>
          ))}
        </div>
      </fieldset>

      {method === "bank_transfer" && (
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label="Name on the sending account (optional)" name="sender_name" value={senderName} onChange={(event) => setSenderName(event.target.value)} error={errors.sender_name} />
          <TextField label="Date of transfer" name="transferred_on" type="date" max={today} value={transferredOn} onChange={(event) => setTransferredOn(event.target.value)} error={errors.transferred_on} />
        </div>
      )}
      <TextField label="Note (optional, staff only)" name="note" maxLength={255} placeholder={method === "pos" ? "e.g. POS receipt number" : "e.g. seen on the GTBank statement"} value={note} onChange={(event) => setNote(event.target.value)} error={errors.note} />
      <OptionalReceipt label={method === "bank_transfer" ? "Bank alert or screenshot" : "POS slip or receipt"} onChange={setReceipt} error={errors.proof?.[0]} />

      <div className="flex flex-wrap gap-2">
        <Button onClick={save} disabled={pending}>
          {pending ? <DotLoader className="text-current" label="Recording" /> : `Record ${formatNaira(amount)} received`}
        </Button>
        {onCancel && (
          <Button variant="ghost" onClick={onCancel} disabled={pending}>
            Back
          </Button>
        )}
      </div>
    </div>
  );
}
