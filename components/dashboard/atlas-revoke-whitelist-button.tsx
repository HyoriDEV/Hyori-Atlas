"use client";

import { useId, useState, useTransition } from "react";
import { toast } from "sonner";

import { revokeWhitelist } from "@/lib/actions/whitelist-actions";
import { Button } from "@/components/ui/button";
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
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";

export function AtlasRevokeWhitelistButton({
  playerId,
  pseudo,
}: {
  playerId: string;
  pseudo: string;
}) {
  const [open, setOpen] = useState(false);
  const [silent, setSilent] = useState(false);
  const [isPending, startTransition] = useTransition();
  const silentId = useId();

  function handleConfirm() {
    startTransition(async () => {
      try {
        await revokeWhitelist(playerId, silent);
        toast.success(
          silent
            ? `${pseudo} a été retiré de la whitelist sans notification Discord.`
            : `${pseudo} a été retiré de la whitelist.`
        );
        setOpen(false);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Une erreur est survenue.");
      }
    });
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (isPending) return;
        if (next) setSilent(false);
        setOpen(next);
      }}
    >
      <AlertDialogTrigger render={<Button size="sm" variant="outline" />}>
        Retirer la WL
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Retirer de la whitelist</AlertDialogTitle>
          <AlertDialogDescription>
            {pseudo} repassera en liste d&apos;attente. S&apos;il est connecté en jeu et absent de
            la whitelist locale du serveur, il sera expulsé.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="flex items-center gap-2">
          <Checkbox
            id={silentId}
            checked={silent}
            onCheckedChange={setSilent}
            disabled={isPending}
          />
          <Label htmlFor={silentId}>Retirer sans notification Discord</Label>
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>Annuler</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={handleConfirm} disabled={isPending}>
            Retirer
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
