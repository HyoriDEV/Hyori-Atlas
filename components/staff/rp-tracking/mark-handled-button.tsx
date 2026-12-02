"use client";

import { useTransition } from "react";
import { Check, CheckCircle, ArrowsCounterClockwise } from "@phosphor-icons/react";
import { toast } from "sonner";

import { markRpTrackingHandledAction } from "@/lib/actions/rp-tracking-actions";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

interface MarkHandledButtonProps {
  conversationId: string;
  isHandled: boolean;
  playerName?: string;
  variant?: "table" | "header";
  className?: string;
  compactOnMobile?: boolean;
}

export function MarkHandledButton({
  conversationId,
  isHandled,
  playerName,
  variant = "table",
  className,
  compactOnMobile = false,
}: MarkHandledButtonProps) {
  const [isPending, startTransition] = useTransition();
  const actionLabel = isHandled ? "Marquer à traiter" : "Marquer comme traité";

  const handleToggle = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    startTransition(async () => {
      const nextHandled = !isHandled;
      const res = await markRpTrackingHandledAction(conversationId, nextHandled);
      if (res.success) {
        toast.success(
          nextHandled
            ? `Suivi de ${playerName || "ce joueur"} marqué comme traité.`
            : `Suivi de ${playerName || "ce joueur"} marqué à traiter.`
        );
      } else {
        toast.error(res.error || "Impossible de modifier le statut.");
      }
    });
  };

  if (variant === "table") {
    return (
      <TooltipProvider delay={200}>
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="sm"
                onClick={handleToggle}
                disabled={isPending}
                className={cn(
                  "size-8 p-0 transition-colors",
                  isHandled
                    ? "text-emerald-600 hover:bg-emerald-500/10 hover:text-emerald-700 dark:text-emerald-400 dark:hover:text-emerald-300"
                    : "text-muted-foreground hover:bg-emerald-500/10 hover:text-emerald-600",
                  className
                )}
                aria-label={actionLabel}
              >
                {isPending ? (
                  <ArrowsCounterClockwise className="text-muted-foreground size-4 animate-spin" />
                ) : isHandled ? (
                  <CheckCircle weight="fill" className="size-4" />
                ) : (
                  <Check className="size-4" />
                )}
              </Button>
            }
          />
          <TooltipContent side="top">{actionLabel}</TooltipContent>
        </Tooltip>
      </TooltipProvider>
    );
  }

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={handleToggle}
      disabled={isPending}
      aria-label={compactOnMobile ? actionLabel : undefined}
      title={compactOnMobile ? actionLabel : undefined}
      className={cn(
        "h-8 gap-2 text-xs font-medium",
        compactOnMobile && "max-lg:size-8 max-lg:p-0",
        className
      )}
    >
      {isHandled ? (
        <ArrowsCounterClockwise className={cn("size-3.5", isPending && "animate-spin")} />
      ) : (
        <CheckCircle className={cn("size-3.5", isPending && "animate-spin")} />
      )}
      <span className={compactOnMobile ? "hidden lg:inline" : undefined}>{actionLabel}</span>
    </Button>
  );
}
