"use client";

import { useId, useState, useTransition } from "react";
import {
  ArrowsLeftRight,
  Check,
  CheckCircle,
  DiscordLogo,
  Flag,
  Plus,
} from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { resumeClassTransfer, transferOfficialClass } from "@/lib/actions/class-transfer-actions";
import { CHARACTER_CLASSES, type CharacterClass } from "@/lib/character-classes";

export function AtlasClassTransfer({
  playerId,
  sheetId,
  characterName,
  assignedClass,
  canManage,
  operation,
}: {
  playerId: string;
  sheetId?: string;
  characterName?: string;
  assignedClass: CharacterClass | null;
  canManage: boolean;
  operation?: {
    id: string;
    error: string | null;
    dmUncertain: boolean;
    finishedAt: Date | null;
  };
}) {
  const router = useRouter();
  const discordId = useId();
  const discordLabelId = useId();
  const discordDetailsId = useId();
  const [mode, setMode] = useState<"transfer" | "resend" | null>(null);
  const [destination, setDestination] = useState<CharacterClass | null>(null);
  const [withDiscord, setWithDiscord] = useState(true);
  const [pending, startTransition] = useTransition();
  const current = CHARACTER_CLASSES.find((item) => item.id === assignedClass);

  function submit(resume: boolean, resend = false) {
    if (!sheetId || !canManage) return;
    const toClass = destination;
    startTransition(async () => {
      try {
        const result =
          resume && operation
            ? await resumeClassTransfer(playerId, sheetId, operation.id, resend)
            : toClass
              ? await transferOfficialClass({
                  playerId,
                  sheetId,
                  fromClass: assignedClass,
                  toClass,
                  withDiscord,
                })
              : null;

        if (!result) return;
        if (result.error) {
          toast.error(result.error);
          return;
        }
        setMode(null);
        if (result.discordComplete === false) {
          toast.warning("Classe enregistrée. La passation Discord reste à terminer.");
        } else {
          toast.success(resume ? "Passation Discord terminée." : "Classe enregistrée.");
        }
      } catch {
        toast.error("La demande a été interrompue. Consulte son état sur la fiche.");
      } finally {
        router.refresh();
      }
    });
  }

  return (
    <section aria-label="Classe officielle" className="border-border bg-card rounded-xl border">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 px-4 py-3.5">
        <div className="flex min-w-0 items-center gap-3">
          <div className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-lg">
            {current ? <current.icon size={20} /> : <Flag size={20} />}
          </div>
          <div className="min-w-0">
            <p className="text-muted-foreground text-xs font-medium">Classe officielle</p>
            <p className="text-sm font-semibold">
              {current?.singularLabel ?? (sheetId ? "Non attribuée" : "Aucun personnage actif")}
            </p>
            {characterName && (
              <p className="text-muted-foreground truncate text-xs">{characterName}</p>
            )}
          </div>
        </div>
        {canManage && sheetId && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={pending}
            onClick={() => {
              setDestination(null);
              setWithDiscord(true);
              setMode("transfer");
            }}
          >
            {assignedClass ? <ArrowsLeftRight /> : <Plus />}
            {assignedClass ? "Transférer la classe" : "Attribuer une classe"}
          </Button>
        )}
      </div>
      {operation && (
        <div className="border-border flex flex-wrap items-center justify-between gap-2 border-t px-4 py-2.5">
          <div className="flex items-start gap-2 text-xs" role="status">
            {operation.finishedAt ? (
              <CheckCircle size={16} className="text-primary shrink-0" />
            ) : (
              <DiscordLogo size={16} className="text-muted-foreground shrink-0" />
            )}
            <div>
              <p className="font-medium">
                {operation.finishedAt
                  ? "Passation Discord terminée"
                  : "Passation Discord à terminer"}
              </p>
              {operation.error && (
                <p className="text-muted-foreground mt-0.5 break-words">{operation.error}</p>
              )}
              {operation.dmUncertain && (
                <p className="text-muted-foreground mt-0.5">
                  La livraison du message privé est incertaine.
                </p>
              )}
            </div>
          </div>
          {!operation.finishedAt && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={pending}
              onClick={() => (operation.dmUncertain ? setMode("resend") : submit(true))}
            >
              Reprendre la passation
            </Button>
          )}
        </div>
      )}

      <Dialog
        open={mode !== null}
        onOpenChange={(open) => {
          if (!open && !pending) setMode(null);
        }}
      >
        <DialogContent className="max-h-[calc(100dvh-2rem)] gap-0 overflow-y-auto p-0 sm:max-w-lg">
          <DialogHeader className="border-border border-b px-5 pt-5 pr-12 pb-4 sm:px-6 sm:pr-12">
            <DialogTitle>
              {mode === "resend"
                ? "Renvoyer le message privé"
                : assignedClass
                  ? "Transférer la classe"
                  : "Attribuer une classe"}
            </DialogTitle>
            <DialogDescription>
              {mode === "resend"
                ? "Le premier message a peut-être été livré. Confirmer peut envoyer une seconde invitation."
                : characterName}
            </DialogDescription>
          </DialogHeader>
          {mode === "transfer" && (
            <div className="space-y-5 px-5 py-5 sm:px-6">
              <div className="bg-muted/50 flex flex-wrap items-center gap-2 rounded-lg px-3 py-2.5 text-sm">
                <span className="text-muted-foreground">Classe actuelle</span>
                <span className="ml-auto flex items-center gap-2 font-medium">
                  {current && <current.icon size={16} />}
                  {current?.singularLabel ?? "Non attribuée"}
                </span>
              </div>
              <fieldset disabled={pending}>
                <legend className="mb-2.5 text-sm font-semibold">Nouvelle classe</legend>
                <div className="grid gap-2 sm:grid-cols-2">
                  {CHARACTER_CLASSES.filter(({ id }) => id !== assignedClass).map((item) => (
                    <label
                      key={item.id}
                      className="border-border bg-background hover:border-primary/50 has-checked:border-primary has-checked:bg-primary/10 has-focus-visible:ring-ring flex min-h-12 cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-sm font-medium transition-colors has-focus-visible:ring-2 has-disabled:cursor-default"
                    >
                      <input
                        type="radio"
                        name="destination-class"
                        className="peer sr-only"
                        checked={destination === item.id}
                        onChange={() => setDestination(item.id)}
                      />
                      <item.icon size={18} className="text-primary shrink-0" />
                      <span className="flex-1">{item.singularLabel}</span>
                      <Check
                        size={16}
                        weight="bold"
                        className="text-primary invisible shrink-0 peer-checked:visible"
                      />
                    </label>
                  ))}
                </div>
              </fieldset>
              <div className="border-border bg-muted/30 rounded-lg border p-3">
                <div className="flex items-center gap-2.5">
                  <DiscordLogo size={20} className="text-muted-foreground shrink-0" />
                  <label
                    id={discordLabelId}
                    htmlFor={discordId}
                    className="flex-1 text-sm font-semibold"
                  >
                    Effectuer la passation sur Discord
                  </label>
                  <Switch
                    id={discordId}
                    aria-labelledby={discordLabelId}
                    aria-describedby={discordDetailsId}
                    checked={withDiscord}
                    onCheckedChange={setWithDiscord}
                    disabled={pending}
                  />
                </div>
                <p
                  id={discordDetailsId}
                  className="text-muted-foreground mt-2 text-xs leading-relaxed"
                >
                  {withDiscord
                    ? "Le bot change les rôles de classe, retire le joueur des autres serveurs de village et lui envoie la nouvelle invitation en privé."
                    : "Seule la classe est enregistrée dans Atlas."}
                </p>
              </div>
            </div>
          )}
          <DialogFooter className="border-border bg-muted/30 border-t px-5 py-3.5 sm:px-6">
            <Button variant="outline" onClick={() => setMode(null)} disabled={pending}>
              Annuler
            </Button>
            <Button
              onClick={() => submit(mode === "resend", mode === "resend")}
              disabled={pending || (mode === "transfer" && !destination)}
            >
              {pending
                ? "En cours…"
                : mode === "resend"
                  ? "Renvoyer le message"
                  : assignedClass
                    ? "Confirmer le transfert"
                    : "Attribuer la classe"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
