"use client";

import { useRef, useState, type ReactNode } from "react";
import Link from "next/link";

import { CopyButton } from "@/components/player/copy-button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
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
  const [open, setOpen] = useState(false);
  const [loadedPreview, setLoadedPreview] = useState<StaffPlayerPreview | null>();
  const isLoading = useRef(false);
  const playerPreview = preview ?? loadedPreview;

  async function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen);
    if (!nextOpen || !playerId || loadedPreview || isLoading.current) return;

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
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger
        nativeButton={false}
        role="link"
        openOnHover
        closeDelay={120}
        aria-label={ariaLabel}
        aria-keyshortcuts="ArrowDown"
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            void handleOpenChange(true);
          }
        }}
        render={<Link href={href} prefetch={false} />}
        className={cn(
          "focus-visible:outline-ring w-fit rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2",
          className
        )}
      >
        {children}
      </PopoverTrigger>
      <PopoverContent
        aria-label="Résumé du personnage"
        initialFocus={false}
        onClick={(event) => event.stopPropagation()}
        side="right"
        sideOffset={8}
        className="ring-border w-fit max-w-[min(17rem,calc(100vw-2rem))] px-3 py-2.5 motion-reduce:animate-none"
      >
        {playerPreview ? (
          <div className="flex flex-col items-start gap-1 whitespace-normal">
            {playerPreview.name ? (
              <CopyButton
                value={playerPreview.name}
                label={`Copier le nom RP : ${playerPreview.name}`}
                className="text-primary hover:text-primary h-auto min-w-0 justify-start px-0 py-0 text-left font-semibold whitespace-normal [&_svg]:shrink-0"
              >
                <span className="wrap-anywhere">{playerPreview.name}</span>
              </CopyButton>
            ) : (
              <span className="text-muted-foreground">Nom RP non renseigné</span>
            )}
            <span className="text-muted-foreground wrap-break-word">
              {playerPreview.className ?? "Aucune classe attribuée"}
            </span>
            <span className="text-muted-foreground wrap-break-word">
              {registrationStatusLabels[playerPreview.registrationStatus]}
            </span>
          </div>
        ) : (
          <span className="text-muted-foreground">
            {loadedPreview === null ? "Aperçu indisponible" : "Chargement…"}
          </span>
        )}
      </PopoverContent>
    </Popover>
  );
}
