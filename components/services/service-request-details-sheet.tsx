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
        <div className="flex shrink-0 justify-end px-4 pt-3 sm:px-6">
          <SheetClose
            render={<Button variant="ghost" size="icon" aria-label="Fermer la demande" />}
          >
            <X />
          </SheetClose>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-6 sm:px-6">
          <div className="mx-auto flex max-w-xl flex-col gap-5">
            <SheetHeader className="gap-2.5 p-0">
              <SheetTitle className="text-xl leading-snug font-semibold wrap-anywhere">
                {title}
              </SheetTitle>
              {badges}
            </SheetHeader>
            {children}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
