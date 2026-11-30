"use client";

import type { ReactNode } from "react";
import { ListBullets } from "@phosphor-icons/react";

import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

/** Détails de la demande sur petit écran (le panneau latéral n'est visible qu'en `lg`). */
export function ServiceRequestDetailsSheet({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <Sheet>
      <SheetTrigger
        render={
          <Button
            variant="outline"
            size="sm"
            className={cn(
              "h-8 shrink-0 gap-1 px-2 text-xs font-medium shadow-2xs sm:gap-1.5 sm:px-2.5",
              className
            )}
            title="Voir les détails de la demande"
          >
            <ListBullets className="text-muted-foreground size-4 shrink-0" />
            <span className="hidden sm:inline">Détails</span>
          </Button>
        }
      />
      <SheetContent side="right" className="flex h-full w-full flex-col p-0 sm:max-w-md">
        <SheetHeader className="border-border/50 shrink-0 border-b p-4">
          <SheetTitle className="font-heading text-base font-semibold">
            Détails de la demande
          </SheetTitle>
          <SheetDescription className="text-muted-foreground text-xs">
            Formulaire envoyé au staff
          </SheetDescription>
        </SheetHeader>
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">{children}</div>
      </SheetContent>
    </Sheet>
  );
}
