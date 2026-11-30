"use client";

import { useActionState, useState, useTransition, useMemo } from "react";
import { toast } from "sonner";
import { Check, UploadSimple, Trash, ArrowsClockwise } from "@phosphor-icons/react";

import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { saveGlobalSettingsAction } from "@/lib/actions/settings-actions";
import { uploadCountdownVideoAction } from "@/lib/actions/countdown-video-actions";
import { refreshAllSkinsStaffAction } from "@/lib/actions/minecraft-actions";
import { GlobalSettings } from "@/lib/generated/prisma/client";
import type { ServiceType } from "@/lib/generated/prisma/enums";
import { cn } from "@/lib/utils";
import { serviceDefinitions, serviceModuleFieldName } from "@/lib/service-requests";
import { DiscordSettingsTab, type DiscordTemplateData } from "./discord-settings-tab";
import { GalleryCategoryManager } from "./gallery-category-manager";
import { TicketsSettingsTab } from "./tickets-settings-tab";
import type { TicketCategoryConfigData } from "@/lib/actions/ticket-config-actions";
import type { GalleryCategoryItemConfig } from "@/lib/gallery-category-config";

interface SettingsFormProps {
  defaultValues: GlobalSettings & {
    updatedBy?: {
      minecraftUsername: string | null;
      discordDisplayName: string | null;
      discordUsername: string | null;
    } | null;
    countdownEnabled?: boolean;
    countdownBadgeText?: string | null;
    countdownTitle?: string;
    countdownSubtitle?: string | null;
    countdownTargetDate?: Date | null;
    countdownVideoType?: string;
    countdownVideoUrl?: string | null;
    countdownDiscordUrl?: string | null;
    publicNewsEnabled?: boolean;
    publicRulesEnabled?: boolean;
    publicLoreEnabled?: boolean;
    publicGalleryEnabled?: boolean;
    gallerySubmissionsEnabled?: boolean;
    galleryAutoApprove?: boolean;
    galleryMaxDailyUploads?: number;
    retentionGhostDays?: number;
    retentionEstablishedHours?: number;
    retentionDropPercentage?: number;
    retentionAbsenceDays?: number;
    retentionInactiveDays?: number;
  };
  initialDiscordTemplates?: DiscordTemplateData[];
  initialGalleryCategories?: GalleryCategoryItemConfig[];
  initialTicketCategories?: TicketCategoryConfigData[];
}

export function SettingsForm({
  defaultValues,
  initialDiscordTemplates = [],
  initialGalleryCategories = [],
  initialTicketCategories = [],
}: SettingsFormProps) {
  const { initialDate, initialTime } = useMemo(() => {
    if (!defaultValues.countdownTargetDate) return { initialDate: "", initialTime: "18:00" };
    try {
      const d = new Date(defaultValues.countdownTargetDate);
      if (isNaN(d.getTime())) return { initialDate: "", initialTime: "18:00" };
      const pad = (n: number) => String(n).padStart(2, "0");
      return {
        initialDate: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
        initialTime: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
      };
    } catch {
      return { initialDate: "", initialTime: "18:00" };
    }
  }, [defaultValues.countdownTargetDate]);

  const [countdownEnabled, setCountdownEnabled] = useState(defaultValues.countdownEnabled ?? false);
  const [datePart, setDatePart] = useState(initialDate);
  const [timePart, setTimePart] = useState(initialTime);
  const [videoType, setVideoType] = useState(defaultValues.countdownVideoType || "URL");
  const [videoUrl, setVideoUrl] = useState(defaultValues.countdownVideoUrl || "");
  const [isUploadingVideo, startUploadTransition] = useTransition();
  const [isSyncingSkins, startSkinSync] = useTransition();

  const handleSyncAllSkins = () => {
    startSkinSync(async () => {
      try {
        const res = await refreshAllSkinsStaffAction();
        if (res.success && res.summary) {
          toast.success(
            `Synchronisation terminée : ${res.summary.synced} skins mis à jour sur ${res.summary.totalEligible}.`
          );
        } else {
          toast.error(res.error || "Échec de la synchronisation des skins.");
        }
      } catch {
        toast.error("Erreur inattendue lors de la synchronisation.");
      }
    });
  };

  const combinedTargetDate = useMemo(() => {
    if (!datePart) return "";
    return `${datePart}T${timePart || "00:00"}`;
  }, [datePart, timePart]);

  const setPreset = (type: "tonight" | "tomorrow" | "weekend" | "in3days" | "in1week") => {
    const now = new Date();
    const target = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");

    if (type === "tonight") {
      target.setHours(20, 0, 0, 0);
      if (target <= now) target.setDate(target.getDate() + 1);
    } else if (type === "tomorrow") {
      target.setDate(target.getDate() + 1);
      target.setHours(18, 0, 0, 0);
    } else if (type === "weekend") {
      const day = now.getDay();
      const diff = (6 - day + 7) % 7 || 7;
      target.setDate(now.getDate() + diff);
      target.setHours(18, 0, 0, 0);
    } else if (type === "in3days") {
      target.setDate(target.getDate() + 3);
      target.setHours(18, 0, 0, 0);
    } else if (type === "in1week") {
      target.setDate(target.getDate() + 7);
      target.setHours(18, 0, 0, 0);
    }

    setDatePart(`${target.getFullYear()}-${pad(target.getMonth() + 1)}-${pad(target.getDate())}`);
    setTimePart(`${pad(target.getHours())}:${pad(target.getMinutes())}`);
  };

  const clearDate = () => {
    setDatePart("");
    setTimePart("18:00");
  };

  const [, formAction, isPending] = useActionState(
    async (_prevState: unknown, formData: FormData) => {
      try {
        const result = await saveGlobalSettingsAction(formData);
        if (result.success) {
          toast.success("Paramètres enregistrés avec succès.");
        }
        return result;
      } catch {
        toast.error("Erreur lors de l'enregistrement des paramètres.");
        return { success: false };
      }
    },
    null
  );

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 100 * 1024 * 1024) {
      toast.error("La vidéo dépasse 100 Mo.");
      return;
    }

    startUploadTransition(async () => {
      const data = new FormData();
      data.append("videoFile", file);

      toast.info("Téléversement de la vidéo...");
      const res = await uploadCountdownVideoAction(data);

      if (res.success && res.url) {
        setVideoUrl(res.url);
        setVideoType("FILE");
        toast.success("Vidéo téléversée avec succès.");
      } else {
        toast.error(res.error || "Échec du téléversement.");
      }
    });
  };

  const lastUpdatedFormatted = useMemo(() => {
    if (!defaultValues.updatedAt) return null;
    try {
      return new Intl.DateTimeFormat("fr-FR", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date(defaultValues.updatedAt));
    } catch {
      return null;
    }
  }, [defaultValues.updatedAt]);

  return (
    <form action={formAction} className="flex flex-col gap-6">
      <Tabs defaultValue="modules" className="w-full gap-6">
        <TabsList className="bg-muted/50 p-1">
          <TabsTrigger value="modules">Modules</TabsTrigger>
          <TabsTrigger value="pages">Pages</TabsTrigger>
          <TabsTrigger value="countdown">Accueil</TabsTrigger>
          <TabsTrigger value="minecraft">Minecraft</TabsTrigger>
          <TabsTrigger value="retention">Rétention & Alertes</TabsTrigger>
          <TabsTrigger value="tickets">Tickets</TabsTrigger>
          <TabsTrigger value="discord">Discord</TabsTrigger>
        </TabsList>

        {/* 1. MODULES */}
        <TabsContent value="modules" keepMounted={true} className="flex flex-col gap-6">
          <div className="bg-card divide-y rounded-lg border">
            <SettingRow
              name="registrationEnabled"
              label="Inscriptions (via Discord)"
              defaultChecked={defaultValues.registrationEnabled}
            />
            <SettingRow
              name="interviewBookingEnabled"
              label="Réservation d'entretiens Whitelist"
              defaultChecked={defaultValues.interviewBookingEnabled}
            />
            <SettingRow
              name="ticketCreationEnabled"
              label="Ouverture de tickets"
              defaultChecked={defaultValues.ticketCreationEnabled}
            />
            <SettingRow
              name="rpTrackingAccessEnabled"
              label="Accès au Suivi RP"
              defaultChecked={defaultValues.rpTrackingAccessEnabled}
            />
            <SettingRow
              name="chapterWritingEnabled"
              label="Écriture de narration (Chapitres)"
              defaultChecked={defaultValues.chapterWritingEnabled}
            />
            <SettingRow
              name="bdaReportSubmissionEnabled"
              label="Soumission de rapports BDA"
              defaultChecked={defaultValues.bdaReportSubmissionEnabled}
            />
          </div>
          <ServiceModuleSettings
            key={defaultValues.disabledServiceTypes.join(",")}
            initialDisabledTypes={defaultValues.disabledServiceTypes}
            isSaving={isPending}
          />
        </TabsContent>

        {/* 2. PAGES (Fusion Pages publiques & Galerie) */}
        <TabsContent value="pages" keepMounted={true} className="flex flex-col gap-6">
          <div className="flex flex-col gap-2">
            <span className="text-muted-foreground px-1 text-xs font-semibold tracking-wider uppercase">
              Pages publiques
            </span>
            <div className="bg-card divide-y rounded-lg border">
              <SettingRow
                name="publicNewsEnabled"
                label="Page Actualités (/news)"
                defaultChecked={defaultValues.publicNewsEnabled ?? true}
              />
              <SettingRow
                name="publicRulesEnabled"
                label="Page Règlement (/rules)"
                defaultChecked={defaultValues.publicRulesEnabled ?? true}
              />
              <SettingRow
                name="publicLoreEnabled"
                label="Page Univers & Lore (/lore)"
                defaultChecked={defaultValues.publicLoreEnabled ?? true}
              />
              <SettingRow
                name="publicGalleryEnabled"
                label="Page Galerie (/gallery)"
                defaultChecked={defaultValues.publicGalleryEnabled ?? true}
              />
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-muted-foreground px-1 text-xs font-semibold tracking-wider uppercase">
              Paramètres de la galerie
            </span>
            <div className="bg-card divide-y rounded-lg border">
              <SettingRow
                name="gallerySubmissionsEnabled"
                label="Autoriser les soumissions de captures"
                defaultChecked={defaultValues.gallerySubmissionsEnabled ?? true}
              />
              <SettingRow
                name="galleryAutoApprove"
                label="Publication automatique (sans modération préalable)"
                defaultChecked={defaultValues.galleryAutoApprove ?? false}
              />
              <div className="flex items-center justify-between p-4">
                <div className="flex flex-col gap-0.5">
                  <span className="text-sm font-medium">Limite quotidienne par joueur</span>
                  <span className="text-muted-foreground text-xs">
                    Nombre maximum de captures qu&apos;un joueur peut soumettre par jour
                  </span>
                </div>
                <input
                  type="number"
                  name="galleryMaxDailyUploads"
                  min="1"
                  max="50"
                  defaultValue={defaultValues.galleryMaxDailyUploads ?? 5}
                  className="border-input bg-background w-20 rounded-md border px-3 py-1.5 text-right text-sm font-medium"
                />
              </div>
            </div>
          </div>

          {/* Interface compacte pour les catégories d'images */}
          <GalleryCategoryManager initialCategories={initialGalleryCategories} />
        </TabsContent>

        {/* 3. ACCUEIL & COMPTE À REBOURS */}
        <TabsContent value="countdown" keepMounted={true} className="flex flex-col gap-6">
          {/* Section Compte à rebours */}
          <Card className="border-border/60">
            <CardHeader className="p-4 pb-3 sm:p-5 sm:pb-4">
              <div
                onClick={() => setCountdownEnabled(!countdownEnabled)}
                className="flex cursor-pointer items-center justify-between select-none"
              >
                <div className="flex flex-col gap-0.5">
                  <CardTitle className="text-sm font-semibold">
                    Activer le compte à rebours sur l&apos;accueil
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Affiche un minuteur décomptant le temps restant jusqu&apos;à la date
                    d&apos;échéance sur la page d&apos;accueil.
                  </CardDescription>
                </div>
                <div onClick={(e) => e.stopPropagation()} className="flex items-center">
                  <Switch
                    id="countdownEnabled"
                    name="countdownEnabled"
                    value="true"
                    checked={countdownEnabled}
                    onCheckedChange={setCountdownEnabled}
                  />
                </div>
              </div>
            </CardHeader>

            <input
              type="hidden"
              id="countdownTargetDate"
              name="countdownTargetDate"
              value={combinedTargetDate}
            />

            {countdownEnabled ? (
              <CardContent className="border-t p-4 pt-4 sm:p-5 sm:pt-4">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground text-xs font-medium">
                      Date &amp; heure d&apos;échéance
                    </span>
                    {datePart && (
                      <button
                        type="button"
                        onClick={clearDate}
                        className="text-muted-foreground hover:text-destructive text-xs transition-colors hover:underline"
                      >
                        Effacer la date
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPreset("tonight")}
                      className="border-border bg-muted/30 hover:bg-muted text-foreground/80 rounded-md border px-2.5 py-1 text-xs transition-colors"
                    >
                      Ce soir (20h)
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreset("tomorrow")}
                      className="border-border bg-muted/30 hover:bg-muted text-foreground/80 rounded-md border px-2.5 py-1 text-xs transition-colors"
                    >
                      Demain (18h)
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreset("weekend")}
                      className="border-border bg-muted/30 hover:bg-muted text-foreground/80 rounded-md border px-2.5 py-1 text-xs transition-colors"
                    >
                      Ce samedi (18h)
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreset("in3days")}
                      className="border-border bg-muted/30 hover:bg-muted text-foreground/80 rounded-md border px-2.5 py-1 text-xs transition-colors"
                    >
                      +3 jours
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreset("in1week")}
                      className="border-border bg-muted/30 hover:bg-muted text-foreground/80 rounded-md border px-2.5 py-1 text-xs transition-colors"
                    >
                      +1 semaine
                    </button>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <input
                      type="date"
                      value={datePart}
                      onChange={(e) => setDatePart(e.target.value)}
                      className="border-input bg-background focus:ring-ring w-full cursor-pointer rounded-md border px-3 py-2 text-sm focus:ring-2 focus:outline-none"
                    />
                    <input
                      type="time"
                      value={timePart}
                      onChange={(e) => setTimePart(e.target.value)}
                      className="border-input bg-background focus:ring-ring w-full cursor-pointer rounded-md border px-3 py-2 text-sm focus:ring-2 focus:outline-none"
                    />
                  </div>
                </div>
              </CardContent>
            ) : (
              <CardContent className="p-4 pt-0 sm:p-5 sm:pt-0">
                <p className="text-muted-foreground text-xs italic">
                  Le compte à rebours est actuellement désactivé. La page d&apos;accueil affichera
                  le contenu ci-dessous sans minuteur.
                </p>
              </CardContent>
            )}
          </Card>

          {/* Section Contenu & Médias */}
          <Card className="border-border/60">
            <CardHeader className="p-4 pb-2 sm:p-5 sm:pb-3">
              <CardTitle className="text-sm font-semibold">
                Contenu &amp; Médias de l&apos;accueil
              </CardTitle>
              <CardDescription className="text-xs">
                Personnalisez les textes de présentation et la vidéo d&apos;arrière-plan de la page
                d&apos;accueil.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 p-4 pt-2 sm:p-5 sm:pt-3">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="countdownBadgeText"
                    className="text-muted-foreground text-xs font-medium"
                  >
                    En-tête éditorial
                  </label>
                  <input
                    type="text"
                    id="countdownBadgeText"
                    name="countdownBadgeText"
                    defaultValue={
                      defaultValues.countdownBadgeText || "Hyori RP — Lancement Officiel"
                    }
                    placeholder="Hyori RP — Lancement Officiel"
                    className="border-input bg-background focus:ring-ring w-full rounded-md border px-3 py-2 text-sm focus:ring-2 focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="countdownTitle"
                    className="text-muted-foreground text-xs font-medium"
                  >
                    Titre principal
                  </label>
                  <input
                    type="text"
                    id="countdownTitle"
                    name="countdownTitle"
                    defaultValue={defaultValues.countdownTitle || "Lancement Officiel de Hyori RP"}
                    placeholder="Lancement Officiel de Hyori RP"
                    className="border-input bg-background focus:ring-ring w-full rounded-md border px-3 py-2 text-sm focus:ring-2 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="countdownSubtitle"
                    className="text-muted-foreground text-xs font-medium"
                  >
                    Sous-titre
                  </label>
                  <input
                    type="text"
                    id="countdownSubtitle"
                    name="countdownSubtitle"
                    defaultValue={
                      defaultValues.countdownSubtitle ??
                      "Le compte à rebours est lancé. Préparez-vous à entrer dans l'histoire."
                    }
                    placeholder="Sous-titre"
                    className="border-input bg-background focus:ring-ring w-full rounded-md border px-3 py-2 text-sm focus:ring-2 focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="countdownDiscordUrl"
                    className="text-muted-foreground text-xs font-medium"
                  >
                    Lien d&apos;invitation Discord
                  </label>
                  <input
                    type="url"
                    id="countdownDiscordUrl"
                    name="countdownDiscordUrl"
                    defaultValue={defaultValues.countdownDiscordUrl || "https://discord.gg/hyori"}
                    placeholder="https://discord.gg/hyori"
                    className="border-input bg-background focus:ring-ring w-full rounded-md border px-3 py-2 text-sm focus:ring-2 focus:outline-none"
                  />
                </div>
              </div>

              {/* Vidéo d'ambiance */}
              <div className="space-y-3 pt-2">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground text-xs font-medium">
                    Vidéo d&apos;arrière-plan
                  </span>

                  <div className="bg-muted inline-flex rounded-md border p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setVideoType("URL")}
                      className={cn(
                        "rounded px-2.5 py-0.5 font-medium transition-all",
                        videoType === "URL"
                          ? "bg-background text-foreground shadow-2xs"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      Lien URL / YouTube
                    </button>
                    <button
                      type="button"
                      onClick={() => setVideoType("FILE")}
                      className={cn(
                        "rounded px-2.5 py-0.5 font-medium transition-all",
                        videoType === "FILE"
                          ? "bg-background text-foreground shadow-2xs"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      Fichier local
                    </button>
                  </div>
                </div>

                <input type="hidden" name="countdownVideoType" value={videoType} />
                <input type="hidden" name="countdownVideoUrl" value={videoUrl} />

                {videoType === "URL" ? (
                  <div className="flex gap-2">
                    <input
                      type="url"
                      value={videoUrl}
                      onChange={(e) => setVideoUrl(e.target.value)}
                      placeholder="https://www.youtube.com/watch?v=... ou lien direct .mp4"
                      className="border-input bg-background focus:ring-ring w-full rounded-md border px-3 py-2 text-sm focus:ring-2 focus:outline-none"
                    />
                    {videoUrl && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => setVideoUrl("")}
                      >
                        <Trash className="text-destructive size-4" />
                      </Button>
                    )}
                  </div>
                ) : (
                  <div className="flex items-center gap-3">
                    <label className="border-input bg-muted/30 hover:bg-muted/50 flex cursor-pointer items-center gap-2 rounded-md border border-dashed px-4 py-2 text-xs font-medium transition-colors">
                      <UploadSimple className="text-muted-foreground size-4" />
                      <span>
                        {isUploadingVideo ? "Téléversement..." : "Sélectionner un fichier vidéo"}
                      </span>
                      <input
                        type="file"
                        accept="video/mp4,video/webm,video/ogg,video/quicktime"
                        onChange={handleFileUpload}
                        disabled={isUploadingVideo}
                        className="sr-only"
                      />
                    </label>
                    {videoUrl && (
                      <div className="text-muted-foreground flex items-center gap-2 text-xs">
                        <Check className="size-3.5 text-emerald-500" />
                        <span className="max-w-[240px] truncate">{videoUrl}</span>
                        <button
                          type="button"
                          onClick={() => setVideoUrl("")}
                          className="text-destructive ml-1 hover:underline"
                        >
                          Supprimer
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {videoUrl && (
                  <div className="relative aspect-video max-h-44 w-full overflow-hidden rounded-md border bg-black">
                    {videoUrl.includes("youtube.com") || videoUrl.includes("youtu.be") ? (
                      <iframe
                        src={
                          videoUrl.includes("youtu.be/")
                            ? `https://www.youtube-nocookie.com/embed/${videoUrl.split("youtu.be/")[1]?.split("?")[0]}?autoplay=0&controls=1`
                            : `https://www.youtube-nocookie.com/embed/${videoUrl.split("v=")[1]?.split("&")[0]}?autoplay=0&controls=1`
                        }
                        title="Prévisualisation"
                        className="h-full w-full border-0"
                      />
                    ) : (
                      <video controls muted className="h-full w-full object-cover">
                        <source src={videoUrl} />
                      </video>
                    )}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 4. MINECRAFT */}
        <TabsContent value="minecraft" keepMounted={true}>
          <Card>
            <CardContent className="space-y-4 pt-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="minecraftServerAddress"
                    className="text-muted-foreground text-xs font-medium"
                  >
                    Adresse du serveur (IP ou domaine)
                  </label>
                  <input
                    type="text"
                    id="minecraftServerAddress"
                    name="minecraftServerAddress"
                    defaultValue={defaultValues.minecraftServerAddress}
                    placeholder="auth.hyori-rp.fr"
                    className="border-input bg-background focus:ring-ring w-full rounded-md border px-3 py-2 font-mono text-sm focus:ring-2 focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="minecraftServerVersion"
                    className="text-muted-foreground text-xs font-medium"
                  >
                    Version recommandée
                  </label>
                  <input
                    type="text"
                    id="minecraftServerVersion"
                    name="minecraftServerVersion"
                    defaultValue={defaultValues.minecraftServerVersion}
                    placeholder="1.21.11"
                    className="border-input bg-background focus:ring-ring w-full rounded-md border px-3 py-2 font-mono text-sm focus:ring-2 focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="minecraftAuthCommand"
                  className="text-muted-foreground text-xs font-medium"
                >
                  Préfixe de commande de liaison en jeu
                </label>
                <div className="flex items-center">
                  <span className="border-input bg-muted text-muted-foreground flex h-9 items-center rounded-l-md border border-r-0 px-3 font-mono text-sm">
                    /
                  </span>
                  <input
                    type="text"
                    id="minecraftAuthCommand"
                    name="minecraftAuthCommand"
                    defaultValue={defaultValues.minecraftAuthCommand}
                    placeholder="auth"
                    className="border-input bg-background focus:ring-ring h-9 w-full rounded-r-md border px-3 py-1.5 font-mono text-sm focus:ring-2 focus:outline-none"
                  />
                </div>
              </div>

              {/* Synchronisation des skins Minecraft */}
              <div className="flex flex-col gap-3 border-t pt-4">
                <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-col">
                    <span className="text-sm font-medium">Synchronisation des skins</span>
                    <span className="text-muted-foreground text-xs">
                      Tâche automatique planifiée toutes les 1h. Vous pouvez également forcer la
                      synchronisation de tous les skins maintenant.
                    </span>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isSyncingSkins}
                    onClick={handleSyncAllSkins}
                    className="mt-2 shrink-0 sm:mt-0"
                  >
                    <ArrowsClockwise className={cn("size-4", isSyncingSkins && "animate-spin")} />
                    <span>
                      {isSyncingSkins
                        ? "Synchronisation en cours..."
                        : "Synchroniser tous les skins"}
                    </span>
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 5. DISCORD */}
        <TabsContent value="discord" keepMounted={true}>
          <DiscordSettingsTab initialTemplates={initialDiscordTemplates} />
        </TabsContent>

        {/* 6. TICKETS */}
        <TabsContent value="tickets" keepMounted={true}>
          <TicketsSettingsTab initialCategories={initialTicketCategories} />
        </TabsContent>

        {/* 7. RÉTENTION & ALERTES JOUEURS */}
        <TabsContent value="retention" keepMounted={true}>
          <Card>
            <CardHeader>
              <CardTitle>Seuils de Détection du Décrochage Joueur</CardTitle>
              <CardDescription>
                Ces critères globaux déterminent l&apos;attribution automatique des badges d&apos;alerte sur les profils et l&apos;alimentation du tableau d&apos;intervention prioritaire des statistiques.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="grid gap-6 sm:grid-cols-2">
                <div className="space-y-2">
                  <label htmlFor="retentionGhostDays" className="text-xs font-medium">
                    👻 Nouveau fantôme (jours sans connexion)
                  </label>
                  <p className="text-muted-foreground text-xs">
                    Nombre de jours consécutifs après validation de la whitelist sans aucune session pour classer le joueur comme fantôme.
                  </p>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      id="retentionGhostDays"
                      name="retentionGhostDays"
                      min={1}
                      max={60}
                      defaultValue={defaultValues.retentionGhostDays ?? 7}
                      className="border-input bg-background focus:ring-ring w-32 rounded-md border px-3 py-2 text-sm focus:ring-2 focus:outline-none"
                    />
                    <span className="text-muted-foreground text-xs">jours</span>
                  </div>
                </div>

                <div className="space-y-2">
                  <label htmlFor="retentionEstablishedHours" className="text-xs font-medium">
                    ⭐ Joueur établi (heures historiques minimales)
                  </label>
                  <p className="text-muted-foreground text-xs">
                    Volume minimum d&apos;heures de jeu cumulées pour être considéré comme un joueur régulier suivi pour absence ou déclin.
                  </p>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      id="retentionEstablishedHours"
                      name="retentionEstablishedHours"
                      min={1}
                      max={500}
                      defaultValue={defaultValues.retentionEstablishedHours ?? 10}
                      className="border-input bg-background focus:ring-ring w-32 rounded-md border px-3 py-2 text-sm focus:ring-2 focus:outline-none"
                    />
                    <span className="text-muted-foreground text-xs">heures</span>
                  </div>
                </div>

                <div className="space-y-2">
                  <label htmlFor="retentionDropPercentage" className="text-xs font-medium">
                    🔻 Décrochage sévère (chute d&apos;activité minimale)
                  </label>
                  <p className="text-muted-foreground text-xs">
                    Pourcentage de baisse du temps de jeu sur les 7 derniers jours comparé aux 7 jours précédents pour un joueur établi.
                  </p>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      id="retentionDropPercentage"
                      name="retentionDropPercentage"
                      min={10}
                      max={95}
                      defaultValue={defaultValues.retentionDropPercentage ?? 50}
                      className="border-input bg-background focus:ring-ring w-32 rounded-md border px-3 py-2 text-sm focus:ring-2 focus:outline-none"
                    />
                    <span className="text-muted-foreground text-xs">% de baisse</span>
                  </div>
                </div>

                <div className="space-y-2">
                  <label htmlFor="retentionAbsenceDays" className="text-xs font-medium">
                    ⚠️ Absence anormale (jours d&apos;absence)
                  </label>
                  <p className="text-muted-foreground text-xs">
                    Jours sans aucune connexion pour un joueur établi avant déclenchement de l&apos;alerte d&apos;absence.
                  </p>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      id="retentionAbsenceDays"
                      name="retentionAbsenceDays"
                      min={1}
                      max={90}
                      defaultValue={defaultValues.retentionAbsenceDays ?? 7}
                      className="border-input bg-background focus:ring-ring w-32 rounded-md border px-3 py-2 text-sm focus:ring-2 focus:outline-none"
                    />
                    <span className="text-muted-foreground text-xs">jours</span>
                  </div>
                </div>

                <div className="space-y-2">
                  <label htmlFor="retentionInactiveDays" className="text-xs font-medium">
                    💤 Inactif confirmé (délai de churn)
                  </label>
                  <p className="text-muted-foreground text-xs">
                    Nombre de jours consécutifs sans connexion pour catégoriser un joueur whitelisté comme inactif confirmé.
                  </p>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      id="retentionInactiveDays"
                      name="retentionInactiveDays"
                      min={7}
                      max={365}
                      defaultValue={defaultValues.retentionInactiveDays ?? 14}
                      className="border-input bg-background focus:ring-ring w-32 rounded-md border px-3 py-2 text-sm focus:ring-2 focus:outline-none"
                    />
                    <span className="text-muted-foreground text-xs">jours</span>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* BARRE DE SAUVEGARDE ÉPURÉE */}
      <div className="flex items-center justify-between border-t pt-4">
        <span className="text-muted-foreground text-xs">
          {lastUpdatedFormatted ? `Dernière sauvegarde : ${lastUpdatedFormatted}` : ""}
        </span>
        <Button type="submit" disabled={isPending || isUploadingVideo}>
          {isPending ? "Enregistrement..." : "Enregistrer les modifications"}
        </Button>
      </div>
    </form>
  );
}

function ServiceModuleSettings({
  initialDisabledTypes,
  isSaving,
}: {
  initialDisabledTypes: ServiceType[];
  isSaving: boolean;
}) {
  const [disabledTypes, setDisabledTypes] = useState(initialDisabledTypes);
  const enabledCount = serviceDefinitions.filter(({ type }) => !disabledTypes.includes(type)).length;

  return (
    <div className="flex flex-col gap-2">
      <h2 className="px-1 text-sm font-semibold">Services</h2>
      <p className="text-muted-foreground px-1 text-xs">
        Ces réglages contrôlent l’accès côté joueur. Le staff peut toujours consulter et traiter les
        demandes depuis son espace.
      </p>
      <div className="bg-card divide-y rounded-lg border">
        <div className="flex flex-wrap items-center justify-between gap-3 p-4">
          <span className="text-sm font-medium" aria-live="polite">
            Services ouverts aux joueurs ({enabledCount}/{serviceDefinitions.length})
          </span>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isSaving || enabledCount === serviceDefinitions.length}
              onClick={() => setDisabledTypes([])}
            >
              Tout activer
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isSaving || enabledCount === 0}
              onClick={() => setDisabledTypes(serviceDefinitions.map(({ type }) => type))}
            >
              Tout désactiver
            </Button>
          </div>
        </div>
        {serviceDefinitions.map(({ type, label }) => {
          const enabled = !disabledTypes.includes(type);
          return (
            <div key={type} className="flex items-center justify-between gap-4 p-4">
              <span className="text-sm font-medium">{label}</span>
              <input type="hidden" name={serviceModuleFieldName(type)} value={String(enabled)} />
              <Switch
                aria-label={label}
                disabled={isSaving}
                checked={enabled}
                onCheckedChange={(nextEnabled) =>
                  setDisabledTypes((previous) =>
                    nextEnabled ? previous.filter((entry) => entry !== type) : [...previous, type]
                  )
                }
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}

// Ligne de réglage épurée
function SettingRow({
  name,
  label,
  defaultChecked = false,
}: {
  name: string;
  label: string;
  defaultChecked?: boolean;
}) {
  const [checked, setChecked] = useState(defaultChecked);

  return (
    <div
      onClick={() => setChecked(!checked)}
      className="hover:bg-muted/40 flex cursor-pointer items-center justify-between p-4 transition-colors select-none"
    >
      <span className="text-sm font-medium">{label}</span>
      <div onClick={(e) => e.stopPropagation()} className="flex items-center">
        <Switch
          id={`setting-${name}`}
          aria-label={label}
          name={name}
          value="true"
          checked={checked}
          onCheckedChange={setChecked}
        />
      </div>
    </div>
  );
}
