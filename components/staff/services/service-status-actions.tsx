"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowCounterClockwise,
  ArrowsClockwise,
  CaretDown,
  CheckCircle,
  Hourglass,
  Play,
  Trash,
  XCircle,
} from "@phosphor-icons/react";
import { toast } from "sonner";

import {
  deleteServiceRequest,
  updateServiceRequestStatus,
} from "@/lib/actions/service-request-actions";
import { ServiceRequestStatus } from "@/lib/generated/prisma/enums";
import { SERVICE_STATUS_NOTE_MAX_LENGTH, isServiceRequestClosed } from "@/lib/service-requests";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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

type ClosingStatus = typeof ServiceRequestStatus.DONE | typeof ServiceRequestStatus.REFUSED;

export function ServiceStatusActions({
  requestId,
  status,
  isAdmin = false,
  className,
}: {
  requestId: string;
  status: ServiceRequestStatus;
  isAdmin?: boolean;
  className?: string;
}) {
  const router = useRouter();
  const [closingStatus, setClosingStatus] = useState<ClosingStatus | null>(null);
  const [note, setNote] = useState("");
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  const isClosed = isServiceRequestClosed(status);
  const isRefusing = closingStatus === ServiceRequestStatus.REFUSED;

  function changeStatus(nextStatus: ServiceRequestStatus, nextNote?: string, onDone?: () => void) {
    startTransition(async () => {
      try {
        await updateServiceRequestStatus(requestId, nextStatus, nextNote);
        toast.success("Statut mis à jour.", { id: "service-status" });
        onDone?.();
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Une erreur est survenue.", {
          id: "service-status",
        });
      }
    });
  }

  function handleConfirmClose() {
    if (!closingStatus) return;
    changeStatus(closingStatus, note, () => {
      setClosingStatus(null);
      setNote("");
    });
  }

  function handleDelete() {
    startTransition(async () => {
      try {
        await deleteServiceRequest(requestId);
        toast.success("Demande supprimée définitivement.", { id: "service-delete" });
        setDeleteOpen(false);
        router.push("/staff/services");
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Une erreur est survenue.", {
          id: "service-delete",
        });
      }
    });
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="outline"
              size="default"
              className={cn("h-8 gap-1 px-2 text-xs font-medium sm:gap-1.5 sm:px-3", className)}
              disabled={isPending}
            >
              <ArrowsClockwise className="size-3.5" />
              <span className="hidden sm:inline">Passer en</span>
              <CaretDown className="size-3 opacity-60" />
            </Button>
          }
        />
        <DropdownMenuContent align="end" className="w-56">
          {isClosed ? (
            <DropdownMenuItem
              onClick={() => changeStatus(ServiceRequestStatus.IN_PROGRESS)}
              disabled={isPending}
              className="cursor-pointer gap-2"
            >
              <ArrowCounterClockwise className="size-4 text-emerald-500" />
              <div className="flex flex-col">
                <span className="text-xs font-medium">En cours</span>
                <span className="text-muted-foreground text-[10px]">Rouvrir la demande</span>
              </div>
            </DropdownMenuItem>
          ) : (
            <>
              {status !== ServiceRequestStatus.PENDING && (
                <DropdownMenuItem
                  onClick={() => changeStatus(ServiceRequestStatus.PENDING)}
                  disabled={isPending}
                  className="cursor-pointer gap-2"
                >
                  <Hourglass className="size-4 text-amber-500" />
                  <div className="flex flex-col">
                    <span className="text-xs font-medium">En attente</span>
                    <span className="text-muted-foreground text-[10px]">
                      Remettre dans la file
                    </span>
                  </div>
                </DropdownMenuItem>
              )}
              {status !== ServiceRequestStatus.IN_PROGRESS && (
                <DropdownMenuItem
                  onClick={() => changeStatus(ServiceRequestStatus.IN_PROGRESS)}
                  disabled={isPending}
                  className="cursor-pointer gap-2"
                >
                  <Play className="size-4 text-emerald-500" />
                  <div className="flex flex-col">
                    <span className="text-xs font-medium">En cours</span>
                    <span className="text-muted-foreground text-[10px]">
                      Prendre la demande en charge
                    </span>
                  </div>
                </DropdownMenuItem>
              )}
              <DropdownMenuItem
                onClick={() => setClosingStatus(ServiceRequestStatus.DONE)}
                disabled={isPending}
                className="cursor-pointer gap-2"
              >
                <CheckCircle className="text-primary size-4" />
                <div className="flex flex-col">
                  <span className="text-xs font-medium">Terminée</span>
                  <span className="text-muted-foreground text-[10px]">
                    Service rendu, clore la demande
                  </span>
                </div>
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => setClosingStatus(ServiceRequestStatus.REFUSED)}
                disabled={isPending}
                className="cursor-pointer gap-2"
              >
                <XCircle className="text-destructive size-4" />
                <div className="flex flex-col">
                  <span className="text-xs font-medium">Refusée</span>
                  <span className="text-muted-foreground text-[10px]">
                    Refuser avec une raison
                  </span>
                </div>
              </DropdownMenuItem>
            </>
          )}

          {isAdmin && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant="destructive"
                onClick={() => setDeleteOpen(true)}
                disabled={isPending}
                className="text-destructive focus:text-destructive cursor-pointer gap-2"
              >
                <Trash className="size-4" />
                <div className="flex flex-col">
                  <span className="text-xs font-medium">Supprimer définitivement</span>
                  <span className="text-muted-foreground text-[10px]">Action irréversible</span>
                </div>
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <AlertDialog
        open={closingStatus !== null}
        onOpenChange={(open) => {
          if (!open) {
            setClosingStatus(null);
            setNote("");
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {isRefusing ? "Refuser la demande" : "Terminer la demande"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {isRefusing
                ? "La raison est envoyée au joueur (demande et MP Discord). Les réponses seront fermées."
                : "Le joueur est prévenu (demande et MP Discord). Les réponses seront fermées."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Textarea
            rows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={SERVICE_STATUS_NOTE_MAX_LENGTH}
            placeholder={
              isRefusing ? "Raison du refus (obligatoire)..." : "Message au joueur (facultatif)..."
            }
            className="resize-none text-xs"
            disabled={isPending}
          />
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isPending}>Annuler</AlertDialogCancel>
            <AlertDialogAction
              variant={isRefusing ? "destructive" : "default"}
              onClick={handleConfirmClose}
              disabled={isPending || (isRefusing && note.trim().length < 3)}
            >
              {isRefusing ? "Refuser" : "Terminer"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {isAdmin && (
        <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Supprimer définitivement la demande</AlertDialogTitle>
              <AlertDialogDescription>
                Cette action est irréversible. La demande et tous ses messages seront supprimés.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={isPending}>Annuler</AlertDialogCancel>
              <AlertDialogAction variant="destructive" onClick={handleDelete} disabled={isPending}>
                {isPending ? "Suppression en cours..." : "Supprimer définitivement"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </>
  );
}
