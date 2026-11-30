"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Tag, FloppyDisk } from "@phosphor-icons/react";

import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { saveGalleryCategoriesConfigAction } from "@/lib/actions/gallery-actions";
import type { GalleryCategoryItemConfig } from "@/lib/gallery-category-config";

interface GalleryCategoryManagerProps {
  initialCategories?: GalleryCategoryItemConfig[];
}

export function GalleryCategoryManager({ initialCategories = [] }: GalleryCategoryManagerProps) {
  const [categories, setCategories] = useState<GalleryCategoryItemConfig[]>(initialCategories);
  const [isPending, startTransition] = useTransition();

  const handleToggleCategory = (id: string, enabled: boolean) => {
    setCategories((prev) => prev.map((cat) => (cat.id === id ? { ...cat, enabled } : cat)));
  };

  const handleLabelChange = (id: string, label: string) => {
    setCategories((prev) => prev.map((cat) => (cat.id === id ? { ...cat, label } : cat)));
  };

  const handleSave = () => {
    const atLeastOneEnabled = categories.some((c) => c.enabled);
    if (!atLeastOneEnabled) {
      toast.error("Au moins une catégorie doit être activée.");
      return;
    }

    startTransition(async () => {
      try {
        await saveGalleryCategoriesConfigAction(categories);
        toast.success("Catégories de la galerie enregistrées avec succès.");
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : "Erreur lors de l'enregistrement des catégories."
        );
      }
    });
  };

  return (
    <Card className="gap-0 p-0">
      <div className="bg-muted/25 border-b px-4 py-4 sm:px-5">
        <h3 className="font-heading flex items-center gap-2 text-lg font-semibold">
          <Tag aria-hidden className="text-primary size-5" />
          Catégories d’images
        </h3>
        <p className="text-muted-foreground mt-1 text-xs">
          Choisissez les catégories proposées et leur libellé. Gardez au moins une catégorie active.
        </p>
      </div>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          handleSave();
        }}
      >
        <div className="divide-y">
          {categories.map((cat) => (
            <div
              key={cat.id}
              className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_auto] sm:px-5"
            >
              <label
                className="cursor-pointer text-sm font-medium"
                htmlFor={`cat-switch-${cat.id}`}
              >
                {categoryLabels[cat.id]}
              </label>
              <Input
                aria-label={`Libellé affiché pour ${categoryLabels[cat.id]}`}
                value={cat.label}
                onChange={(e) => handleLabelChange(cat.id, e.target.value)}
                disabled={!cat.enabled}
                placeholder="Libellé affiché"
                className="col-span-2 row-start-2 sm:col-span-1 sm:col-start-2 sm:row-start-1"
              />
              <Switch
                id={`cat-switch-${cat.id}`}
                checked={cat.enabled}
                onCheckedChange={(checked) => handleToggleCategory(cat.id, checked)}
              />
            </div>
          ))}
        </div>
        <div className="flex justify-end border-t px-4 py-3 sm:px-5">
          <Button type="submit" variant="outline" disabled={isPending}>
            <FloppyDisk />
            {isPending ? "Enregistrement…" : "Enregistrer les catégories"}
          </Button>
        </div>
      </form>
    </Card>
  );
}

const categoryLabels: Record<GalleryCategoryItemConfig["id"], string> = {
  PAYSAGE: "Paysage",
  SCENE_RP: "Scène RP",
  PORTRAIT: "Portrait",
  ARCHITECTURE: "Architecture",
  EVENEMENT: "Événement",
};
