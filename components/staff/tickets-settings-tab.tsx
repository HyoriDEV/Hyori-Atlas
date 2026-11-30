"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Plus, PencilSimple, Trash, ShieldCheck, Tag, ArrowRight } from "@phosphor-icons/react";

import { Role } from "@/lib/generated/prisma/enums";
import { staffRoleLabels } from "@/lib/navigation";
import {
  saveTicketCategoryAction,
  deleteTicketCategoryAction,
  saveTicketSubcategoryAction,
  deleteTicketSubcategoryAction,
  type TicketCategoryConfigData,
  type TicketSubcategoryConfigData,
} from "@/lib/actions/ticket-config-actions";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

interface TicketsSettingsTabProps {
  initialCategories?: TicketCategoryConfigData[];
  onOpenDiscord: () => void;
}

const STAFF_ROLES: Role[] = [
  Role.ADMIN,
  Role.HELPER,
  Role.CONFLICT_MANAGEMENT,
  Role.RP_TRACKING,
  Role.EVENT,
  Role.DEVELOPER,
];

export function TicketsSettingsTab({
  initialCategories = [],
  onOpenDiscord,
}: TicketsSettingsTabProps) {
  const [categories, setCategories] = useState<TicketCategoryConfigData[]>(initialCategories);

  // Category Edit Modal State
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Partial<TicketCategoryConfigData> | null>(
    null
  );
  const [isSavingCategory, startSaveCategoryTransition] = useTransition();

  // Subcategory Edit Modal State
  const [subcategoryModalOpen, setSubcategoryModalOpen] = useState(false);
  const [editingSubcategory, setEditingSubcategory] =
    useState<Partial<TicketSubcategoryConfigData> | null>(null);
  const [isSavingSubcategory, startSaveSubcategoryTransition] = useTransition();

  // Handle Category Save
  const handleSaveCategory = () => {
    if (!editingCategory?.name?.trim() || !editingCategory?.slug?.trim()) {
      toast.error("Le nom et le slug de la catégorie sont obligatoires.");
      return;
    }

    startSaveCategoryTransition(async () => {
      try {
        const res = await saveTicketCategoryAction({
          id: editingCategory.id,
          slug: editingCategory.slug || "",
          name: editingCategory.name || "",
          description: editingCategory.description,
          icon: editingCategory.icon,
          enabled: editingCategory.enabled ?? true,
          allowedRoles: editingCategory.allowedRoles ?? [],
        });

        if (res.success) {
          toast.success(editingCategory.id ? "Catégorie modifiée !" : "Nouvelle catégorie créée !");
          setCategoryModalOpen(false);
          setCategories((prev) => {
            if (editingCategory.id) {
              return prev.map((c) =>
                c.id === editingCategory.id
                  ? { ...c, ...(editingCategory as TicketCategoryConfigData) }
                  : c
              );
            }
            return [
              ...prev,
              {
                id: `temp_${Date.now()}`,
                slug: editingCategory.slug!,
                name: editingCategory.name!,
                description: editingCategory.description || null,
                icon: editingCategory.icon || null,
                order: prev.length,
                enabled: editingCategory.enabled ?? true,
                allowedRoles: editingCategory.allowedRoles ?? [],
                subcategories: [],
              },
            ];
          });
        } else {
          toast.error(res.error || "Erreur lors de l'enregistrement.");
        }
      } catch {
        toast.error("Erreur inattendue.");
      }
    });
  };

  // Handle Category Delete / Disable
  const handleDeleteCategory = (cat: TicketCategoryConfigData) => {
    if (!confirm(`Supprimer ou désactiver la catégorie "${cat.name}" ?`)) return;
    startSaveCategoryTransition(async () => {
      const res = await deleteTicketCategoryAction(cat.id);
      if (res.success) {
        toast.success(res.message || "Catégorie retirée avec succès.");
        setCategories((prev) => prev.filter((c) => c.id !== cat.id));
      } else {
        toast.error(res.error || "Impossible de supprimer.");
      }
    });
  };

  // Handle Subcategory Save
  const handleSaveSubcategory = () => {
    if (
      !editingSubcategory?.name?.trim() ||
      !editingSubcategory?.slug?.trim() ||
      !editingSubcategory?.categoryId
    ) {
      toast.error("Le nom, le slug et la catégorie parente sont obligatoires.");
      return;
    }

    startSaveSubcategoryTransition(async () => {
      try {
        const res = await saveTicketSubcategoryAction({
          id: editingSubcategory.id,
          categoryId: editingSubcategory.categoryId || "",
          slug: editingSubcategory.slug || "",
          name: editingSubcategory.name || "",
          description: editingSubcategory.description,
          placeholderSubject: editingSubcategory.placeholderSubject,
          placeholderDescription: editingSubcategory.placeholderDescription,
          enabled: editingSubcategory.enabled ?? true,
        });

        if (res.success) {
          toast.success(
            editingSubcategory.id ? "Sous-catégorie modifiée !" : "Nouvelle sous-catégorie créée !"
          );
          setSubcategoryModalOpen(false);
          setCategories((prev) =>
            prev.map((cat) => {
              if (cat.id !== editingSubcategory.categoryId) return cat;
              if (editingSubcategory.id) {
                return {
                  ...cat,
                  subcategories: cat.subcategories.map((s) =>
                    s.id === editingSubcategory.id
                      ? { ...s, ...(editingSubcategory as TicketSubcategoryConfigData) }
                      : s
                  ),
                };
              }
              return {
                ...cat,
                subcategories: [
                  ...cat.subcategories,
                  {
                    id: `temp_sub_${Date.now()}`,
                    categoryId: editingSubcategory.categoryId!,
                    slug: editingSubcategory.slug!,
                    name: editingSubcategory.name!,
                    description: editingSubcategory.description || null,
                    order: cat.subcategories.length,
                    enabled: editingSubcategory.enabled ?? true,
                    placeholderSubject: editingSubcategory.placeholderSubject || null,
                    placeholderDescription: editingSubcategory.placeholderDescription || null,
                  },
                ],
              };
            })
          );
        } else {
          toast.error(res.error || "Erreur lors de l'enregistrement.");
        }
      } catch {
        toast.error("Erreur inattendue.");
      }
    });
  };

  // Handle Subcategory Delete
  const handleDeleteSubcategory = (sub: TicketSubcategoryConfigData) => {
    if (!confirm(`Supprimer ou désactiver la sous-catégorie "${sub.name}" ?`)) return;
    startSaveSubcategoryTransition(async () => {
      const res = await deleteTicketSubcategoryAction(sub.id);
      if (res.success) {
        toast.success(res.message || "Sous-catégorie retirée.");
        setCategories((prev) =>
          prev.map((cat) => {
            if (cat.id !== sub.categoryId) return cat;
            return {
              ...cat,
              subcategories: cat.subcategories.filter((s) => s.id !== sub.id),
            };
          })
        );
      } else {
        toast.error(res.error || "Erreur de suppression.");
      }
    });
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-heading text-lg font-semibold">Catégories de tickets</h3>
          <Button
            type="button"
            variant="link"
            onClick={onOpenDiscord}
            className="h-auto px-0 py-1 text-xs"
          >
            Configurer les notifications Discord <ArrowRight />
          </Button>
        </div>
        <Button
          type="button"
          size="sm"
          onClick={() => {
            setEditingCategory({
              name: "",
              slug: "",
              description: "",
              enabled: true,
              allowedRoles: [Role.ADMIN],
            });
            setCategoryModalOpen(true);
          }}
        >
          <Plus className="size-3.5" />
          <span>Nouvelle catégorie</span>
        </Button>
      </div>

      <div className="flex flex-col gap-4">
        {categories.length === 0 && (
          <p className="text-muted-foreground rounded-lg border border-dashed p-6 text-center text-sm">
            Aucune catégorie de tickets configurée.
          </p>
        )}
        {categories.map((cat) => (
          <Card
            key={cat.id}
            className={cn("gap-0 overflow-hidden p-0", !cat.enabled && "opacity-60")}
          >
            <CardHeader className="bg-muted/25 grid-cols-[minmax(0,1fr)] border-b p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Tag className="text-primary size-4 shrink-0" />
                  <span className="text-base font-semibold wrap-anywhere">{cat.name}</span>
                  <Badge
                    variant="outline"
                    className="max-w-full text-xs wrap-anywhere whitespace-normal"
                  >
                    {cat.slug}
                  </Badge>
                  {!cat.enabled && (
                    <Badge variant="destructive" className="text-xs">
                      Désactivée
                    </Badge>
                  )}
                  <span className="text-muted-foreground text-xs">
                    ({cat.subcategories.length} sous-catégorie
                    {cat.subcategories.length > 1 ? "s" : ""})
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="gap-1.5"
                    onClick={() => {
                      setEditingSubcategory({
                        categoryId: cat.id,
                        name: "",
                        slug: "",
                        description: "",
                        placeholderSubject: "",
                        placeholderDescription: "",
                        enabled: true,
                      });
                      setSubcategoryModalOpen(true);
                    }}
                  >
                    <Plus className="size-3" />
                    <span>Sous-catégorie</span>
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="gap-1.5"
                    onClick={() => {
                      setEditingCategory(cat);
                      setCategoryModalOpen(true);
                    }}
                  >
                    <PencilSimple className="size-3" />
                    <span>Modifier</span>
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label={`Supprimer la catégorie ${cat.name}`}
                    className="text-destructive hover:bg-destructive/10"
                    onClick={() => handleDeleteCategory(cat)}
                  >
                    <Trash className="size-3" />
                  </Button>
                </div>
              </div>

              {cat.description && (
                <p className="text-muted-foreground mt-1 text-xs">{cat.description}</p>
              )}
            </CardHeader>

            <CardContent className="flex flex-col gap-3 p-3.5 sm:p-4">
              {/* Rôles staff autorisés */}
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="text-muted-foreground flex items-center gap-1 text-xs font-medium">
                  <ShieldCheck className="text-primary size-3.5" /> Rôles staff autorisés :
                </span>
                {cat.allowedRoles && cat.allowedRoles.length > 0 ? (
                  cat.allowedRoles.map((r) => (
                    <Badge key={r} variant="secondary" className="px-1.5 py-0 text-xs">
                      {staffRoleLabels[r] || r}
                    </Badge>
                  ))
                ) : (
                  <span className="text-muted-foreground text-xs italic">
                    Tous les administrateurs
                  </span>
                )}
              </div>

              {/* Sous-catégories compactes */}
              {cat.subcategories.length > 0 ? (
                <div className="bg-muted/10 divide-y rounded-md border">
                  {cat.subcategories.map((sub) => (
                    <div
                      key={sub.id}
                      className="hover:bg-muted/20 flex flex-wrap items-center justify-between gap-3 p-2.5 text-xs transition-colors"
                    >
                      <div className="flex min-w-0 flex-col gap-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-foreground font-medium wrap-anywhere">
                            {sub.name}
                          </span>
                          <Badge
                            variant="outline"
                            className="max-w-full py-0 text-xs wrap-anywhere whitespace-normal"
                          >
                            {sub.slug}
                          </Badge>
                          {!sub.enabled && (
                            <Badge variant="destructive" className="py-0 text-xs">
                              Désactivée
                            </Badge>
                          )}
                        </div>
                        {sub.description && (
                          <p className="text-muted-foreground text-xs wrap-anywhere">
                            {sub.description}
                          </p>
                        )}
                        {sub.placeholderSubject && (
                          <p className="text-muted-foreground text-xs wrap-anywhere italic">
                            Sujet : {sub.placeholderSubject}
                          </p>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="px-2"
                          onClick={() => {
                            setEditingSubcategory(sub);
                            setSubcategoryModalOpen(true);
                          }}
                        >
                          <PencilSimple className="mr-1 size-3" />
                          Éditer
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          aria-label={`Supprimer la sous-catégorie ${sub.name}`}
                          className="text-destructive hover:bg-destructive/10"
                          onClick={() => handleDeleteSubcategory(sub)}
                        >
                          <Trash className="size-3" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-muted-foreground rounded-md border border-dashed py-3 text-center text-xs">
                  Aucune sous-catégorie configurée pour le moment.
                </div>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      {/* MODALE : ÉDITION CATÉGORIE */}
      <Dialog open={categoryModalOpen} onOpenChange={setCategoryModalOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingCategory?.id ? "Modifier la catégorie" : "Nouvelle catégorie de ticket"}
            </DialogTitle>
          </DialogHeader>

          <div className="flex flex-col gap-4 py-2">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="cat-name">Nom d&apos;affichage</Label>
                <Input
                  id="cat-name"
                  value={editingCategory?.name || ""}
                  onChange={(e) => setEditingCategory((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Ex: Ticket RP, Ticket technique..."
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="cat-slug">Identifiant technique (slug)</Label>
                <Input
                  id="cat-slug"
                  value={editingCategory?.slug || ""}
                  onChange={(e) => setEditingCategory((p) => ({ ...p, slug: e.target.value }))}
                  placeholder="Ex: rp, technique..."
                  disabled={Boolean(editingCategory?.id)}
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="cat-desc">Description courte pour le joueur</Label>
              <Textarea
                id="cat-desc"
                rows={2}
                value={editingCategory?.description || ""}
                onChange={(e) => setEditingCategory((p) => ({ ...p, description: e.target.value }))}
                placeholder="Explication claire du but de cette catégorie..."
              />
            </div>

            {/* Rôles staff autorisés */}
            <div className="flex flex-col gap-2">
              <Label className="text-sm font-semibold">
                Rôles staff autorisés à voir cette catégorie
              </Label>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {STAFF_ROLES.map((role) => {
                  const isChecked = editingCategory?.allowedRoles?.includes(role) ?? false;
                  return (
                    <label
                      key={role}
                      className={cn(
                        "border-border text-muted-foreground flex cursor-pointer items-center gap-2 rounded border p-2 text-xs transition-colors",
                        isChecked && "border-primary bg-primary/5 text-foreground font-medium"
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setEditingCategory((p) => {
                            const roles = p?.allowedRoles || [];
                            return {
                              ...p,
                              allowedRoles: checked
                                ? [...roles, role]
                                : roles.filter((r) => r !== role),
                            };
                          });
                        }}
                        className="border-border text-primary rounded"
                      />
                      <span>{staffRoleLabels[role] || role}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <span className="text-sm">Catégorie active (visible à la création)</span>
              <Switch
                aria-label="Catégorie active"
                checked={editingCategory?.enabled ?? true}
                onCheckedChange={(checked) =>
                  setEditingCategory((p) => ({ ...p, enabled: checked }))
                }
              />
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setCategoryModalOpen(false)}>
              Annuler
            </Button>
            <Button type="button" onClick={handleSaveCategory} disabled={isSavingCategory}>
              {isSavingCategory ? "Enregistrement..." : "Enregistrer"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* MODALE : ÉDITION SOUS-CATÉGORIE */}
      <Dialog open={subcategoryModalOpen} onOpenChange={setSubcategoryModalOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingSubcategory?.id ? "Modifier la sous-catégorie" : "Nouvelle sous-catégorie"}
            </DialogTitle>
          </DialogHeader>

          <div className="flex flex-col gap-4 py-2">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="sub-name">Nom</Label>
                <Input
                  id="sub-name"
                  value={editingSubcategory?.name || ""}
                  onChange={(e) => setEditingSubcategory((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Ex: Demande suivi RP, Report de bug..."
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="sub-slug">Identifiant technique</Label>
                <Input
                  id="sub-slug"
                  value={editingSubcategory?.slug || ""}
                  onChange={(e) => setEditingSubcategory((p) => ({ ...p, slug: e.target.value }))}
                  placeholder="Ex: rp_tracking, bug..."
                  disabled={Boolean(editingSubcategory?.id)}
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="sub-desc">Description indicative</Label>
              <Textarea
                id="sub-desc"
                rows={2}
                value={editingSubcategory?.description || ""}
                onChange={(e) =>
                  setEditingSubcategory((p) => ({ ...p, description: e.target.value }))
                }
                placeholder="Précisez ce que cette sous-catégorie couvre..."
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="sub-placeholder-subject">Exemple de sujet pour le joueur</Label>
              <Input
                id="sub-placeholder-subject"
                value={editingSubcategory?.placeholderSubject || ""}
                onChange={(e) =>
                  setEditingSubcategory((p) => ({ ...p, placeholderSubject: e.target.value }))
                }
                placeholder="Ex: Demande de validation pour un projet de taverne..."
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="sub-placeholder-desc">Indication dans le champ du message</Label>
              <Textarea
                rows={3}
                id="sub-placeholder-desc"
                value={editingSubcategory?.placeholderDescription || ""}
                onChange={(e) =>
                  setEditingSubcategory((p) => ({ ...p, placeholderDescription: e.target.value }))
                }
                placeholder="Ex: Détaillez votre projet, les personnages impliqués..."
              />
            </div>

            <div className="flex items-center justify-between pt-2">
              <span className="text-sm">Sous-catégorie active</span>
              <Switch
                aria-label="Sous-catégorie active"
                checked={editingSubcategory?.enabled ?? true}
                onCheckedChange={(checked) =>
                  setEditingSubcategory((p) => ({ ...p, enabled: checked }))
                }
              />
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setSubcategoryModalOpen(false)}>
              Annuler
            </Button>
            <Button type="button" onClick={handleSaveSubcategory} disabled={isSavingSubcategory}>
              {isSavingSubcategory ? "Enregistrement..." : "Enregistrer"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
