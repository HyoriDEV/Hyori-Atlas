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
  summary,
  children,
}: {
  title: string;
  summary: ReactNode;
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
        className="bg-background text-foreground data-[side=right]:h-dvh data-[side=right]:w-full data-[side=right]:border-l-0 data-[side=right]:sm:max-w-none"
      >
        <div className="shrink-0 px-5 pt-5 pb-3 sm:px-7">
          <div className="mx-auto grid max-w-xl grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
            <SheetHeader className="min-w-0 gap-2 p-0">
              <SheetTitle
                render={<h1 />}
                className="text-xl leading-tight font-medium wrap-anywhere"
              >
                {title}
              </SheetTitle>
            </SheetHeader>
            <SheetClose
              render={<Button variant="ghost" size="icon" aria-label="Fermer la demande" />}
            >
              <X />
            </SheetClose>
            <div className="col-span-2">{summary}</div>
          </div>
        </div>
        <div className="mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col">{children}</div>
      </SheetContent>
    </Sheet>
  );
}
