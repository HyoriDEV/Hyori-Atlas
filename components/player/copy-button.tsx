"use client";

import { useState, type MouseEvent, type ReactNode } from "react";
import { Copy, Check } from "@phosphor-icons/react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface CopyButtonProps {
  value: string;
  className?: string;
  label?: string;
  children?: ReactNode;
}

export function CopyButton({ value, className, label = "Copier", children }: CopyButtonProps) {
  const [copied, setCopied] = useState(false);

  async function handleCopy(event: MouseEvent<HTMLButtonElement>) {
    event.stopPropagation();
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast.success("Copié dans le presse-papiers");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Impossible de copier dans le presse-papiers.");
    }
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size={children ? "xs" : "icon-xs"}
      onClick={handleCopy}
      className={cn("text-muted-foreground hover:text-foreground", className)}
      aria-label={label}
      title={copied ? "Copié !" : label}
    >
      {children}
      {copied ? <Check className="text-emerald-500" /> : <Copy />}
    </Button>
  );
}
