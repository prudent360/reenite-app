"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ExternalLink, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { SwitchField, TextField, TextareaField } from "@/components/ui/form";
import { DotLoader } from "@/components/ui/loader";
import { deleteFormPage, saveFormPage, type FormPageInput } from "@/lib/actions/forms";
import type { FormPage } from "@/lib/types";

/** A form page's wording, web address, WhatsApp number and whether it's live. */
export function FormSettings({ form, defaultWhatsApp }: { form?: FormPage; defaultWhatsApp: string }) {
  const router = useRouter();
  const [values, setValues] = useState({
    title: form?.title ?? "",
    slug: form?.slug ?? "",
    eyebrow: form?.eyebrow ?? "",
    intro: form?.intro ?? "",
    success_message: form?.success_message ?? "",
    whatsapp_number: form?.whatsapp_number ?? "",
    is_published: form?.is_published ?? false,
  });
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [saving, startSaving] = useTransition();
  const [deleting, startDeleting] = useTransition();

  const set = (key: keyof typeof values) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setValues((current) => ({ ...current, [key]: event.target.value }));

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const input: FormPageInput = {
      title: values.title,
      slug: values.slug.trim() || null,
      eyebrow: values.eyebrow.trim() || null,
      intro: values.intro.trim() || null,
      success_message: values.success_message.trim() || null,
      whatsapp_number: values.whatsapp_number.trim() || null,
      is_published: values.is_published,
    };
    startSaving(async () => {
      const result = await saveFormPage(form?.id ?? null, input);
      if (result.ok) {
        setErrors({});
        toast.success(result.message ?? "Saved.");
        if (result.data) setValues((current) => ({ ...current, slug: result.data!.slug }));
        if (!form && result.data) router.push(`/admin/forms/${result.data.id}?created=1`);
      } else {
        setErrors(result.errors ?? {});
        toast.error(result.message ?? "Please check the form.");
      }
    });
  }

  function remove() {
    if (!form) return;
    const responses = form.responses_count ?? 0;
    const warning = responses ? ` Its ${responses} response${responses === 1 ? "" : "s"} will be deleted too.` : "";
    if (!window.confirm(`Delete “${form.title}”?${warning} This can't be undone.`)) return;
    startDeleting(async () => {
      const result = await deleteFormPage(form.id);
      if (result.ok) {
        toast.success(result.message ?? "Deleted.");
        router.push("/admin/forms");
      } else {
        toast.error(result.message ?? "Couldn't delete.");
      }
    });
  }

  return (
    <form onSubmit={submit}>
      <Card>
        <CardHeader
          title="Page"
          description="What people see above the questions."
          action={
            form?.is_published ? (
              <a href={`/forms/${form.slug}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-600 hover:underline">
                View page <ExternalLink className="size-3.5" />
              </a>
            ) : undefined
          }
        />
        <div className="grid gap-5 p-5 sm:grid-cols-2 sm:p-6">
          <TextField label="Title" name="title" value={values.title} onChange={set("title")} error={errors.title} placeholder="e.g. 4-Day Event Coverage Questionnaire" className="sm:col-span-2" />
          <TextField label="Small heading above the title (optional)" name="eyebrow" value={values.eyebrow} onChange={set("eyebrow")} error={errors.eyebrow} placeholder="e.g. Event coverage brief" />
          <TextField
            label="Web address (optional)"
            name="slug"
            value={values.slug}
            onChange={set("slug")}
            error={errors.slug}
            hint={`reenite.com/forms/${values.slug || "made-from-the-title"}`}
          />
          <TextareaField
            label="Introduction (optional)"
            name="intro"
            rows={4}
            value={values.intro}
            onChange={set("intro")}
            error={errors.intro}
            hint="The first paragraph is shown larger. Leave a blank line between paragraphs."
            className="sm:col-span-2"
          />
          <TextareaField
            label="Thank-you message (optional)"
            name="success_message"
            rows={2}
            value={values.success_message}
            onChange={set("success_message")}
            error={errors.success_message}
            placeholder="We have your answers and will be in touch soon."
            className="sm:col-span-2"
          />
          <TextField
            label="WhatsApp number for answers (optional)"
            name="whatsapp_number"
            inputMode="tel"
            value={values.whatsapp_number}
            onChange={set("whatsapp_number")}
            error={errors.whatsapp_number}
            placeholder={defaultWhatsApp}
            hint={`After sending, people can pass their answers to this number on WhatsApp. Leave empty to use ${defaultWhatsApp}.`}
          />
          <div className="flex items-center sm:pt-6">
            <SwitchField
              className="w-full"
              name="is_published"
              label="Published"
              description="Live at its web address. Turn off to hide the page."
              checked={values.is_published}
              onChange={(event) => setValues((current) => ({ ...current, is_published: event.target.checked }))}
            />
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-4 sm:px-6">
          {form ? (
            <Button variant="ghost" className="text-danger" onClick={remove} disabled={deleting}>
              {deleting ? <DotLoader /> : <Trash2 className="size-4" />} Delete form
            </Button>
          ) : (
            <span />
          )}
          <Button type="submit" disabled={saving}>
            {saving ? <DotLoader className="text-current" /> : form ? "Save page" : "Create and add questions"}
          </Button>
        </div>
      </Card>
    </form>
  );
}
