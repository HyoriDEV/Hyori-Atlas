"use client";

import { ShareNetwork } from "@phosphor-icons/react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";

export function ShareLinkButton({ label }: { label: string }) {
  async function copyLink() {
    const linkLabel = label
      .replace(/\s+/g, " ")
      .trim()
      .replace(/[\\`*_[\]<>~|]/g, "\\$&");
    const url = window.location.href.replaceAll("(", "%28").replaceAll(")", "%29");

    try {
      await navigator.clipboard.writeText(`[${linkLabel}](${url})`);
      toast.success("Lien Discord copié dans le presse-papiers.");
    } catch {
      toast.error("Impossible de copier le lien dans le presse-papiers.");
    }
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      title="Copier le lien pour Discord"
      aria-label="Copier le lien pour Discord"
      onClick={copyLink}
    >
      <ShareNetwork />
    </Button>
  );
}
