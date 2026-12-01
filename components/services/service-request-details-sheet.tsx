"use client";

import type { ReactNode } from "react";
import { ListBullets, X } from "@phosphor-icons/react";

import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

export function ServiceRequestDetailsSheet({
  title,
  badges,
  children,
}: {
  title: string;
  badges: ReactNode;
  children: ReactNode;
}) {
  return (
    <Sheet>
      <SheetTrigger
        render={
          <Button variant="outline" size="sm" className="h-8 gap-1.5 px-2 text-xs sm:px-3">
            <ListBullets className="text-muted-foreground size-4 shrink-0" />
            Voir la demande
          </Button>
        }
      />
      <SheetContent
        side="right"
        showCloseButton={false}
        className="data-[side=right]:h-dvh data-[side=right]:w-full data-[side=right]:border-l-0 data-[side=right]:sm:max-w-none"
      >
        <div className="border-border/60 shrink-0 border-b px-4 py-4 sm:px-6">
          <div className="mx-auto flex max-w-xl items-start justify-between gap-2">
            <SheetHeader className="min-w-0 gap-2 p-0">
              <SheetTitle
                render={<h1 />}
                className="text-lg leading-snug font-semibold wrap-anywhere sm:text-xl"
              >
                {title}
              </SheetTitle>
              {badges}
            </SheetHeader>
            <SheetClose
              render={<Button variant="ghost" size="icon" aria-label="Fermer la demande" />}
            >
              <X />
            </SheetClose>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6">
          <div className="mx-auto max-w-xl">{children}</div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
