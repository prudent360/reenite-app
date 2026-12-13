"use client";

import { useState, useTransition } from "react";
import { Gamepad2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, EmptyState } from "@/components/ui/card";
import { DotLoader } from "@/components/ui/loader";
import { saveSpaceGames } from "@/lib/actions/workspace";
import type { Space, SpaceGame } from "@/lib/types";
import { cn } from "@/lib/utils";
import { toKobo, toNaira } from "./form-controls";

type Draft = { key: string; id: number | null; name: string; description: string; price: string; is_active: boolean };

let counter = 0;
const newKey = () => `game_${Date.now().toString(36)}${(++counter).toString(36)}`;

const toDraft = (game: SpaceGame): Draft => ({
  key: `game_${game.id}`,
  id: game.id,
  name: game.name,
  description: game.description ?? "",
  price: toNaira(game.price),
  is_active: game.is_active,
});

const controlClasses = "h-10 w-full min-w-0 rounded-lg border border-border bg-surface px-3 text-sm text-foreground focus:border-brand-500 focus:outline-none aria-invalid:border-danger";

/**
 * The games customers can choose on a games space (the PS5), each with its own price per hour.
 * With at least one game on offer, customers pick a game and pay its hourly price instead of the rates above.
 */
export function GameManager({ space }: { space: Space }) {
  const [drafts, setDrafts] = useState<Draft[]>(() => (space.games ?? []).map(toDraft));
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [saving, startSaving] = useTransition();

  const update = (key: string, patch: Partial<Draft>) => setDrafts((current) => current.map((draft) => (draft.key === key ? { ...draft, ...patch } : draft)));
  const error = (path: string) => errors[path]?.[0];
  const add = () => setDrafts((current) => [...current, { key: newKey(), id: null, name: "", description: "", price: "", is_active: true }]);

  function save() {
    setErrors({});
    startSaving(async () => {
      const result = await saveSpaceGames(
        space.id,
        drafts.map((draft) => ({ id: draft.id, name: draft.name.trim(), description: draft.description.trim() || null, price: toKobo(draft.price), is_active: draft.is_active })),
      );
      if (result.ok) toast.success(result.message);
      else {
        setErrors(result.errors ?? {});
        toast.error(Object.values(result.errors ?? {})[0]?.[0] ?? result.message ?? "We couldn't save the games.");
      }
    });
  }

  const onOffer = drafts.filter((draft) => draft.is_active).length;

  return (
    <Card>
      <CardHeader
        title="Games"
        description={
          drafts.length === 0
            ? "For a games console like the PS5: list the games people can play, each with its own price per hour. With games, customers pick a game when booking and pay its hourly price instead of the rates above."
            : `${onOffer} of ${drafts.length} games on offer. Customers pick a game and how many hours, and pay that game's price per hour.`
        }
        action={
          <Button variant="outline" size="sm" onClick={add} disabled={drafts.length >= 60}>
            <Plus className="size-4" /> Add game
          </Button>
        }
      />

      {drafts.length === 0 ? (
        <div className="p-5 sm:p-6">
          <EmptyState icon={Gamepad2} title="No games" description="This space is booked by its rates." action={<Button onClick={add}>Add a game</Button>} />
        </div>
      ) : (
        <ul className="divide-y divide-border border-t border-border">
          {drafts.map((draft, index) => (
            <li key={draft.key} className="grid grid-cols-2 items-start gap-3 p-4 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1.2fr)_140px_auto_auto] sm:items-center sm:px-6">
              <div className="col-span-2 sm:col-span-1">
                <input
                  aria-label="Game name"
                  value={draft.name}
                  onChange={(event) => update(draft.key, { name: event.target.value })}
                  placeholder="Game, e.g. EA FC 26"
                  maxLength={80}
                  aria-invalid={error(`games.${index}.name`) ? true : undefined}
                  className={cn(controlClasses, "font-semibold")}
                />
                {error(`games.${index}.name`) && <p className="mt-1 text-xs text-danger">{error(`games.${index}.name`)}</p>}
              </div>
              <input
                aria-label={`${draft.name || "Game"} note`}
                value={draft.description}
                onChange={(event) => update(draft.key, { description: event.target.value })}
                placeholder="Note (optional), e.g. Up to 4 players"
                maxLength={200}
                className={cn(controlClasses, "col-span-2 sm:col-span-1")}
              />
              <div>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted">₦</span>
                  <input
                    aria-label={`${draft.name || "Game"} price per hour`}
                    inputMode="decimal"
                    value={draft.price}
                    onChange={(event) => update(draft.key, { price: event.target.value })}
                    placeholder="0"
                    aria-invalid={error(`games.${index}.price`) ? true : undefined}
                    className={cn(controlClasses, "pl-7 pr-12 tabular-nums")}
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted">/ hour</span>
                </div>
                {error(`games.${index}.price`) && <p className="mt-1 text-xs text-danger">{error(`games.${index}.price`)}</p>}
              </div>
              <label className="flex h-10 items-center gap-1.5 text-sm text-foreground">
                <input type="checkbox" checked={draft.is_active} onChange={(event) => update(draft.key, { is_active: event.target.checked })} className="size-4 accent-[#f05a28]" />
                On offer
              </label>
              <button
                type="button"
                onClick={() => setDrafts((current) => current.filter((item) => item.key !== draft.key))}
                className="grid size-10 place-items-center justify-self-end rounded-lg text-muted hover:bg-surface-muted hover:text-danger"
                aria-label={`Remove ${draft.name || "game"}`}
              >
                <Trash2 className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {(drafts.length > 0 || (space.games ?? []).length > 0) && (
        <div className="flex justify-end border-t border-border p-5 sm:px-6">
          <Button onClick={save} disabled={saving}>
            {saving ? <DotLoader className="text-current" label="Saving games" /> : "Save games"}
          </Button>
        </div>
      )}
    </Card>
  );
}
