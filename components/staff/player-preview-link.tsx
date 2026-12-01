"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { registrationStatusBadgeVariant } from "@/lib/atlas-status";
import { registrationStatusLabels } from "@/lib/navigation";
import type { StaffPlayerPreview } from "@/lib/staff-player-preview";
import { cn } from "@/lib/utils";

type PlayerPreviewLinkProps = {
  href: string;
  className?: string;
  children: ReactNode;
  "aria-label"?: string;
} & ({ preview: StaffPlayerPreview; playerId?: never } | { preview?: never; playerId: string });

export function PlayerPreviewLink({
  href,
  preview,
  playerId,
  className,
  children,
  "aria-label": ariaLabel,
}: PlayerPreviewLinkProps) {
  const tooltipId = useId();
  const [loadedPreview, setLoadedPreview] = useState<StaffPlayerPreview | null>();
  const isLoading = useRef(false);
  const playerPreview = preview ?? loadedPreview;

  async function loadPreview(open: boolean) {
    if (!open || !playerId || loadedPreview || isLoading.current) return;

    isLoading.current = true;
    setLoadedPreview(undefined);
    try {
      const response = await fetch(`/api/staff/player-preview/${encodeURIComponent(playerId)}`);
      setLoadedPreview(response.ok ? ((await response.json()) as StaffPlayerPreview) : null);
    } catch {
      setLoadedPreview(null);
    } finally {
      isLoading.current = false;
    }
  }

  return (
    <TooltipProvider delay={300}>
      <Tooltip onOpenChange={loadPreview}>
        <TooltipTrigger
          aria-describedby={tooltipId}
          aria-label={ariaLabel}
          closeDelay={120}
          render={<Link href={href} prefetch={false} />}
          className={cn(
            "decoration-muted-foreground/55 focus-visible:outline-ring w-fit rounded-sm decoration-dotted underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-2 focus-visible:outline-offset-2",
            className
          )}
        >
          {children}
        </TooltipTrigger>
        <TooltipContent
          id={tooltipId}
          role="tooltip"
          side="right"
          sideOffset={8}
          className="bg-popover text-popover-foreground ring-border [&>[data-slot=tooltip-arrow]]:bg-popover max-w-[min(17rem,calc(100vw-2rem))] rounded-lg px-3 py-2.5 shadow-md ring-1 motion-reduce:animate-none"
        >
          {playerPreview ? (
            <div className="flex flex-col items-start gap-1 whitespace-normal">
              <span
                className={cn(
                  "wrap-break-word",
                  playerPreview.name ? "font-semibold" : "text-muted-foreground"
                )}
              >
                {playerPreview.name ?? "Nom RP non renseigné"}
              </span>
              <span className="text-muted-foreground wrap-break-word">
                {playerPreview.className ?? "Aucune classe attribuée"}
              </span>
              <Badge variant={registrationStatusBadgeVariant(playerPreview.registrationStatus)}>
                {registrationStatusLabels[playerPreview.registrationStatus]}
              </Badge>
            </div>
          ) : (
            <span className="text-muted-foreground">
              {loadedPreview === null ? "Aperçu indisponible" : "Chargement…"}
            </span>
          )}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
