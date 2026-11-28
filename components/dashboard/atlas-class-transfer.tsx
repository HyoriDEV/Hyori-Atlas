"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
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
  assignedClass,
  operation,
}: {
  playerId: string;
  sheetId: string;
  assignedClass: CharacterClass;
  operation?: {
    id: string;
    error: string | null;
    dmUncertain: boolean;
    finishedAt: Date | null;
  };
}) {
  const router = useRouter();
  const [mode, setMode] = useState<"transfer" | "resend" | null>(null);
  const [destination, setDestination] = useState<CharacterClass | null>(null);
  const [withDiscord, setWithDiscord] = useState(true);
  const [pending, startTransition] = useTransition();
  const current = CHARACTER_CLASSES.find((item) => item.id === assignedClass);

  function submit(resume: boolean, resend = false) {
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
          toast.success(resume ? "Passation Discord terminée." : "Classe transférée.");
        }
      } catch {
        toast.error("La demande a été interrompue. Consulte son état sur la fiche.");
      } finally {
        router.refresh();
      }
    });
  }

  return (
    <div className="space-y-2">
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
        Transférer la classe
      </Button>
      {operation && (
        <div className="space-y-2 text-sm" role="status">
          <p>
            {operation.finishedAt
              ? "Passation Discord terminée."
              : (operation.error ?? "Passation Discord en attente ou en cours.")}
          </p>
          {!operation.finishedAt && (
            <>
              {operation.dmUncertain && <p>La livraison du message privé est incertaine.</p>}
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={pending}
                onClick={() => (operation.dmUncertain ? setMode("resend") : submit(true))}
              >
                Reprendre la passation Discord
              </Button>
            </>
          )}
        </div>
      )}
      <Dialog
        open={mode !== null}
        onOpenChange={(open) => {
          if (!open && !pending) setMode(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {mode === "resend" ? "Renvoyer le message privé" : "Transférer la classe"}
            </DialogTitle>
            <DialogDescription>
              {mode === "resend"
                ? "Le premier message a peut-être été livré. Confirmer peut envoyer une seconde invitation."
                : `Classe actuelle · ${current?.singularLabel ?? assignedClass}`}
            </DialogDescription>
          </DialogHeader>
          {mode === "transfer" && (
            <div className="space-y-4">
              <fieldset className="space-y-2">
                <legend className="text-sm font-medium">Nouvelle classe</legend>
                {CHARACTER_CLASSES.filter(({ id }) => id !== assignedClass).map((item) => (
                  <label key={item.id} className="flex items-center gap-2 text-sm">
                    <input
                      type="radio"
                      name="destination-class"
                      checked={destination === item.id}
                      onChange={() => setDestination(item.id)}
                      disabled={pending}
                    />
                    {item.singularLabel}
                  </label>
                ))}
              </fieldset>
              <label className="flex items-center gap-2 text-sm font-medium">
                <input
                  type="checkbox"
                  checked={withDiscord}
                  onChange={(event) => setWithDiscord(event.target.checked)}
                  disabled={pending}
                />
                Effectuer la passation sur Discord
              </label>
              <p className="text-muted-foreground text-sm">
                Le bot remplacera les rôles de classe sur le Discord communautaire, retirera le
                joueur des autres serveurs de classe où il est présent et lui enverra l’invitation
                du nouveau village en message privé. Case décochée, seule la classe dans Atlas est
                modifiée.
              </p>
            </div>
          )}
          <DialogFooter>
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
                  : "Confirmer le transfert"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
