"use client";

import { Paperclip } from "lucide-react";
import { toast } from "sonner";
import { MAX_UPLOAD_LABEL, uploadTooLarge } from "@/lib/uploads";

/**
 * An optional receipt for staff: a POS slip, bank alert or screenshot. Works inside a form (by `name`)
 * or controlled (with `onChange`).
 */
export function OptionalReceipt({ name = "proof", label = "Receipt", hint, onChange, error }: { name?: string; label?: string; hint?: string; onChange?: (file: File | null) => void; error?: string }) {
  return (
    <label className="block space-y-1.5">
      <span className="flex items-center gap-1.5 text-sm font-medium text-foreground">
        <Paperclip className="size-4 text-muted" /> {label} <span className="font-normal text-muted">(optional)</span>
      </span>
      <input
        type="file"
        name={name}
        accept="image/jpeg,image/png,image/webp,application/pdf"
        onChange={(event) => {
          const file = event.target.files?.[0] ?? null;
          const tooLarge = file && uploadTooLarge(file, "The file");
          if (tooLarge) {
            toast.error(tooLarge);
            event.target.value = "";
            onChange?.(null);
            return;
          }
          onChange?.(file);
        }}
        className="block w-full max-w-full text-xs text-muted file:mr-3 file:rounded-lg file:border-0 file:bg-navy-50 file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-foreground"
      />
      <span className="block text-xs text-muted">{hint ?? `JPG, PNG, WebP or PDF, up to ${MAX_UPLOAD_LABEL}.`}</span>
      {error && <span className="block text-[13px] text-danger">{error}</span>}
    </label>
  );
}
