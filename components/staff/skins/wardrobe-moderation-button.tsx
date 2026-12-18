"use client";

import { useState, useTransition } from "react";
import { PauseCircle, PlayCircle, Trash } from "@phosphor-icons/react";
import { toast } from "sonner";

import { moderateWardrobe } from "@/lib/actions/wardrobe-actions";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

type ModerationTarget =
  | { action: "delete"; skinId: string; skinName: string; active: boolean }
  | { action: "suspend" | "resume"; playerName: string };

export function WardrobeModerationButton({
  playerId,
  target,
}: {
  playerId: string;
  target: ModerationTarget;
}) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const { action } = target;
  const isDelete = action === "delete";
  const label =
    action === "resume" ? "Réactiver" : action === "suspend" ? "Suspendre" : "Supprimer";
  const title = isDelete
    ? `Supprimer « ${target.skinName} » ?`
    : `${label} la garde-robe de ${target.playerName} ?`;
  const Icon = isDelete ? Trash : action === "suspend" ? PauseCircle : PlayCircle;

  function confirm() {
    startTransition(async () => {
      try {
        const result = await moderateWardrobe(
          playerId,
          action,
          isDelete ? target.skinId : undefined
        );
        if (result.ok) {
          toast.success(result.message);
          setOpen(false);
        } else {
          toast.error(result.message);
        }
      } catch {
        toast.error("La modification de la garde-robe a échoué.");
      }
    });
  }

  return (
    <AlertDialog open={open} onOpenChange={(next) => !pending && setOpen(next)}>
      <AlertDialogTrigger
        render={
          <Button
            variant={isDelete ? "ghost" : "outline"}
            size={isDelete ? "icon-sm" : "sm"}
            aria-label={isDelete ? `Supprimer ${target.skinName}` : `${label} la garde-robe`}
            title={isDelete ? `Supprimer ${target.skinName}` : undefined}
          />
        }
      >
        <Icon />
        {!isDelete && label}
      </AlertDialogTrigger>
      <AlertDialogContent className="w-[calc(100%-2rem)]">
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>
            {isDelete
              ? target.active
                ? "Le skin sera retiré de la garde-robe et le joueur repassera à son skin officiel."
                : "Le skin sera définitivement retiré de la garde-robe du personnage."
              : action === "suspend"
                ? "Le joueur repassera à son skin officiel et perdra l’accès à sa garde-robe sur Atlas et en jeu. Les skins enregistrés seront conservés."
                : "Le joueur pourra de nouveau utiliser sa garde-robe et choisir un skin en jeu."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Annuler</AlertDialogCancel>
          <AlertDialogAction
            variant={action === "resume" ? "default" : "destructive"}
            onClick={confirm}
            disabled={pending}
          >
            {pending ? "En cours…" : label}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
