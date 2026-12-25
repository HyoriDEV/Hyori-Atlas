"use client";

import { useId, useState, useTransition } from "react";
import { toast } from "sonner";

import { acceptWaitlistPlayer, rejectWaitlistPlayer } from "@/lib/actions/waitlist-actions";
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

type PendingAction = "accept" | "reject" | null;

export function WaitlistRowActions({ userId, pseudo }: { userId: string; pseudo: string }) {
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [silent, setSilent] = useState(false);
  const [isPending, startTransition] = useTransition();
  const silentAcceptanceId = useId();
  const silentRejectionId = useId();

  function handleConfirm() {
    if (!pendingAction) return;
    startTransition(async () => {
      try {
        if (pendingAction === "accept") {
          await acceptWaitlistPlayer(userId, silent);
          toast.success(
            silent
              ? `Demande de ${pseudo} acceptée sans notification.`
              : `Demande de ${pseudo} acceptée.`
          );
        } else {
          await rejectWaitlistPlayer(userId, silent);
          toast.warning(
            silent
              ? `Demande de ${pseudo} refusée sans notification.`
              : `Demande de ${pseudo} refusée.`
          );
        }
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Une erreur est survenue.");
      } finally {
        setPendingAction(null);
      }
    });
  }

  return (
    <div className="flex justify-end gap-2">
      <AlertDialog
        open={pendingAction === "accept"}
        onOpenChange={(open) => {
          if (open) setSilent(false);
          setPendingAction(open ? "accept" : null);
        }}
      >
        <AlertDialogTrigger render={<Button size="sm" />}>Accepter</AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Accepter l&apos;inscription</AlertDialogTitle>
            <AlertDialogDescription>
              Accepter la demande d&apos;inscription de {pseudo} ?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="flex items-center gap-2">
            <Checkbox
              id={silentAcceptanceId}
              checked={silent}
              onCheckedChange={setSilent}
              disabled={isPending}
            />
            <Label htmlFor={silentAcceptanceId}>Accepter sans notification Discord</Label>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isPending}>Annuler</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirm} disabled={isPending}>
              Accepter
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={pendingAction === "reject"}
        onOpenChange={(open) => {
          if (open) setSilent(false);
          setPendingAction(open ? "reject" : null);
        }}
      >
        <AlertDialogTrigger render={<Button size="sm" variant="outline" />}>
          Refuser
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Refuser l&apos;inscription</AlertDialogTitle>
            <AlertDialogDescription>
              Refuser la demande d&apos;inscription de {pseudo} ?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="flex items-center gap-2">
            <Checkbox
              id={silentRejectionId}
              checked={silent}
              onCheckedChange={setSilent}
              disabled={isPending}
            />
            <Label htmlFor={silentRejectionId}>Refuser sans notification</Label>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isPending}>Annuler</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={handleConfirm} disabled={isPending}>
              Refuser
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
