"use client";

import dynamic from "next/dynamic";
import { ArrowSquareOut, Eye } from "@phosphor-icons/react";

import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { WardrobeHead } from "@/components/wardrobe-head";

const CharacterSkinPreview = dynamic(
  () => import("@/components/player/character-skin-preview").then((m) => m.CharacterSkinPreview),
  {
    ssr: false,
    loading: () => (
      <p className="text-muted-foreground py-8 text-center text-sm">Chargement de l’aperçu…</p>
    ),
  }
);

export function StaffSkinPreview({
  name,
  url,
  model,
}: {
  name: string;
  url: string;
  model: string;
}) {
  return (
    <Dialog>
      <DialogTrigger
        render={
          <Button
            variant="ghost"
            className="h-auto min-w-0 flex-1 justify-start gap-2.5 px-2 py-1.5"
            aria-label={`Aperçu de ${name}`}
          />
        }
      >
        <WardrobeHead url={url} />
        <span className="min-w-0 flex-1 text-left">
          <span className="block truncate font-medium" title={name}>
            {name}
          </span>
          <span className="text-muted-foreground block text-xs font-normal">
            {model === "slim" ? "Slim" : "Classique"}
          </span>
        </span>
        <Eye className="text-muted-foreground" aria-hidden />
      </DialogTrigger>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="break-words">{name}</DialogTitle>
          <DialogDescription>Modèle {model === "slim" ? "Slim" : "classique"}</DialogDescription>
        </DialogHeader>
        <div className="mx-auto w-full max-w-60">
          <CharacterSkinPreview compact exactTexture skinUrl={url} model={model} />
        </div>
        <DialogFooter>
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            <ArrowSquareOut />
            Ouvrir la texture PNG
          </a>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
