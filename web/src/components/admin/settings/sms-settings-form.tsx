"use client";

import { useState, useTransition } from "react";
import { CircleCheck, Info, MessageSquare, MessageSquareText, Send } from "lucide-react";
import { toast } from "sonner";
import { saveSmsSettings, sendSmsTest } from "@/lib/actions/settings";
import type { SmsSettings } from "@/lib/types";
import { Alert, Badge, Card, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { DotLoader } from "@/components/ui/loader";
import { SwitchField, TextField } from "@/components/ui/form";

/** BulkSMS Nigeria API token and sender ID, plus which booking events send a text. */
export function SmsSettingsForm({ settings }: { settings: SmsSettings }) {
  const [form, setForm] = useState({
    enabled: settings.enabled,
    api_token: "",
    sender_id: settings.sender_id ?? "",
    events: settings.events.filter((event) => event.enabled).map((event) => event.key),
  });
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [saving, startSaving] = useTransition();
  const [testTo, setTestTo] = useState("");
  const [testing, startTesting] = useTransition();
  const [lastTest, setLastTest] = useState<{ ok: boolean; message: string } | null>(null);

  function toggleEvent(key: string, on: boolean) {
    setForm((current) => ({ ...current, events: on ? [...current.events, key] : current.events.filter((event) => event !== key) }));
  }

  function save() {
    startSaving(async () => {
      const result = await saveSmsSettings({
        enabled: form.enabled,
        api_token: form.api_token.trim() || null,
        sender_id: form.sender_id.trim() || null,
        events: form.events,
      });
      setErrors(result.errors ?? {});
      if (result.ok) {
        setForm((current) => ({ ...current, api_token: "" }));
        toast.success(result.message);
      } else {
        toast.error(result.message ?? "Please check the highlighted fields.");
      }
    });
  }

  function test() {
    startTesting(async () => {
      const result = await sendSmsTest(testTo.trim());
      setLastTest({ ok: Boolean(result.ok), message: result.message ?? result.errors?.to?.[0] ?? "The test failed." });
    });
  }

  return (
    <div className="max-w-5xl space-y-6">
      <Alert tone="info" icon={Info} title="How SMS works">
        Customers with a phone number on their account get a short text for each event switched on below, as well as the usual email.
        {" "}{settings.customers_with_phone} {settings.customers_with_phone === 1 ? "customer has" : "customers have"} a phone number so far. Each text is charged to your
        BulkSMS Nigeria wallet, per 160 characters.
      </Alert>

      <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
        <Card>
          <CardHeader
            title={<span className="inline-flex items-center gap-2"><MessageSquare className="size-5 text-brand-500" /> BulkSMS Nigeria</span>}
            description="From your BulkSMS Nigeria dashboard > API."
            action={settings.configured ? <Badge tone="success">Connected</Badge> : <Badge>Off</Badge>}
          />
          <div className="space-y-5 p-5 sm:p-6">
            <div className="rounded-xl border border-border p-4">
              <SwitchField
                label="Enable SMS notifications"
                description="Master switch for all SMS sending. Turn off to stop every text without losing your settings."
                checked={form.enabled}
                onChange={(event) => setForm({ ...form, enabled: event.target.checked })}
              />
            </div>
            <TextField
              label="API token"
              name="api_token"
              type="password"
              value={form.api_token}
              onChange={(event) => setForm({ ...form, api_token: event.target.value })}
              error={errors.api_token}
              inputClassName="font-mono"
              autoComplete="off"
              placeholder={settings.api_token_set ? "••••••••••••••••••••" : undefined}
              hint={
                settings.api_token_set ? (
                  <span className="inline-flex items-center gap-1">
                    <CircleCheck className="size-3.5 text-success" /> Saved. Leave empty to keep it.
                  </span>
                ) : (
                  "Found in your BulkSMS Nigeria dashboard > API section."
                )
              }
            />
            <TextField
              label="Sender ID"
              name="sender_id"
              value={form.sender_id}
              maxLength={11}
              onChange={(event) => setForm({ ...form, sender_id: event.target.value })}
              error={errors.sender_id}
              hint="The name shown as the sender on customers' phones (max 11 characters). It must be approved on your BulkSMS Nigeria account."
            />
          </div>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader title={<span className="inline-flex items-center gap-2"><Send className="size-5 text-brand-500" /> Notification triggers</span>} description="Which events send a text." />
            <div className="space-y-3 p-5 sm:p-6">
              {settings.events.map((event) => (
                <div key={event.key} className="rounded-xl border border-border p-4">
                  <SwitchField
                    label={event.name}
                    description={event.description}
                    checked={form.events.includes(event.key)}
                    onChange={(input) => toggleEvent(event.key, input.target.checked)}
                  />
                  <p className="mt-2 rounded-lg bg-navy-50 px-3 py-2 text-xs leading-relaxed text-muted">{event.text}</p>
                </div>
              ))}
              {errors.events && <p className="text-[13px] text-danger">{errors.events[0]}</p>}
            </div>
          </Card>

          <Card>
            <CardHeader title={<span className="inline-flex items-center gap-2"><MessageSquareText className="size-5 text-brand-500" /> Send test SMS</span>} description="Uses the saved settings. Save first if you changed anything." />
            <div className="space-y-4 p-5 sm:p-6">
              <TextField label="Phone number" name="test_to" type="tel" value={testTo} onChange={(event) => setTestTo(event.target.value)} placeholder="08012345678" />
              <Button variant="outline" className="w-full" onClick={test} disabled={testing || !testTo.trim()}>
                {testing ? <DotLoader className="text-current" label="Sending" /> : <><Send className="size-4" /> Send test SMS</>}
              </Button>
              {lastTest && (
                <Alert tone={lastTest.ok ? "success" : "danger"} icon={MessageSquare} title={lastTest.ok ? "Sent" : "Not sent"}>
                  {lastTest.message}
                </Alert>
              )}
            </div>
          </Card>
        </div>
      </div>

      <div className="flex justify-end">
        <Button onClick={save} disabled={saving}>
          {saving ? <DotLoader className="text-current" label="Saving" /> : "Save SMS settings"}
        </Button>
      </div>
    </div>
  );
}
