"use client";

import { useId, type ReactNode } from "react";
import Link from "next/link";

import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import type { StaffPlayerPreview } from "@/lib/staff-player-preview";
import { cn } from "@/lib/utils";

export function PlayerPreviewLink({
  href,
  preview,
  className,
  children,
}: {
  href: string;
  preview: StaffPlayerPreview | null;
  className?: string;
  children: ReactNode;
}) {
  const tooltipId = useId();

  return (
    <TooltipProvider delay={300}>
      <Tooltip>
        <TooltipTrigger
          aria-describedby={tooltipId}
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
          {preview ? (
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 whitespace-normal">
              <dt className="text-muted-foreground">Nom RP</dt>
              <dd className="font-semibold wrap-break-word">{preview.name ?? "Non renseigné"}</dd>
              <dt className="text-muted-foreground">Métier</dt>
              <dd className="wrap-break-word">{preview.occupation ?? "Non renseigné"}</dd>
              <dt className="text-muted-foreground">Classe</dt>
              <dd className="wrap-break-word">{preview.className ?? "Non attribuée"}</dd>
              {preview.characterStatus && (
                <>
                  <dt className="text-muted-foreground">Personnage</dt>
                  <dd>{preview.characterStatus}</dd>
                </>
              )}
            </dl>
          ) : (
            <span className="text-muted-foreground">Aucune fiche de personnage.</span>
          )}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
