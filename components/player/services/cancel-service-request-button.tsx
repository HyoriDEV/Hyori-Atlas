"use client";

import { useState, useTransition } from "react";
import { X } from "@phosphor-icons/react";
import { toast } from "sonner";

import { cancelServiceRequest } from "@/lib/actions/service-request-actions";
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
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";

export function CancelServiceRequestButton({
  requestId,
  className,
}: {
  requestId: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  function handleConfirm() {
    startTransition(async () => {
      try {
        await cancelServiceRequest(requestId);
        toast.success("Demande annulée.", { id: "service-cancel" });
        setOpen(false);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Une erreur est survenue.", {
          id: "service-cancel",
        });
      }
    });
  }

  return (
    <>
      <Button
        variant="outline"
        className={cn("h-8 gap-1 px-2 text-xs font-medium sm:gap-1.5 sm:px-3", className)}
        onClick={() => setOpen(true)}
        disabled={isPending}
        aria-label="Annuler la demande"
      >
        <X className="size-3.5" />
        <span>
          Annuler<span className="hidden min-[375px]:inline"> la demande</span>
        </span>
      </Button>

      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Annuler la demande</AlertDialogTitle>
            <AlertDialogDescription>
              Le staff ne la traitera plus et les réponses seront fermées. La demande reste
              consultable.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isPending}>Retour</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={handleConfirm} disabled={isPending}>
              {isPending ? "Annulation..." : "Annuler la demande"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
