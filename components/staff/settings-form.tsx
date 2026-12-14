"use client";

import { useActionState, useState, useTransition, useMemo } from "react";
import { toast } from "sonner";
import {
  Check,
  UploadSimple,
  Trash,
  ArrowsClockwise,
  FloppyDisk,
  ClockCounterClockwise,
  UsersThree,
  TShirt,
  Scroll,
  Hourglass,
  Article,
  HardDrives,
  Images,
  Storefront,
  GlobeHemisphereWest,
  Pulse,
  VideoCamera,
  type Icon,
} from "@phosphor-icons/react";

import { Button } from "@/components/ui/button";
import {
  SettingsNavigation,
  SettingsSectionHeading,
  type SettingsSectionId,
} from "./settings-sections";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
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
  const [active, setActive] = useState<SettingsSectionId>("modules");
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

  const setPreset = (type: (typeof datePresets)[number]["id"]) => {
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

  function selectSection(id: SettingsSectionId) {
    setActive(id);
    requestAnimationFrame(() => {
      document.getElementById("settings-heading")?.scrollIntoView({ block: "nearest" });
    });
  }

  const globalSection = active !== "discord" && active !== "tickets";

  return (
    <div className="grid min-w-0 items-start gap-5 lg:grid-cols-[11rem_minmax(0,1fr)] lg:gap-8">
      <SettingsNavigation active={active} onSelect={selectSection} />
      <section id="settings-detail" aria-labelledby="settings-heading" className="min-w-0">
        <SettingsSectionHeading active={active} />
        <form
          action={formAction}
          hidden={!globalSection}
          onInvalidCapture={(event) => {
            const field = event.target;
            if (!(field instanceof HTMLInputElement)) return;
            const section = field.closest<HTMLElement>("[data-settings-section]");
            if (!section?.hidden) return;
            event.preventDefault();
            if (event.currentTarget.querySelector(":invalid") !== field) return;
            setActive(section.dataset.settingsSection as SettingsSectionId);
            requestAnimationFrame(() => {
              field.focus();
              field.reportValidity();
            });
          }}
        >
          {/* Tous les champs globaux restent montés pour la sauvegarde commune. */}
          <div hidden={active !== "modules"} className="space-y-4">
            <SettingsCard title="Admissions et assistance" icon={UsersThree}>
              <SettingRow
                name="registrationEnabled"
                label="Inscriptions via Discord"
                defaultChecked={defaultValues.registrationEnabled}
              />
              <SettingRow
                name="interviewBookingEnabled"
                label="Réservation d’entretiens whitelist"
                defaultChecked={defaultValues.interviewBookingEnabled}
              />
              <SettingRow
                name="ticketCreationEnabled"
                label="Ouverture de tickets"
                defaultChecked={defaultValues.ticketCreationEnabled}
              />
            </SettingsCard>
            <SettingsCard title="Jeu de rôle" icon={Scroll}>
              <SettingRow
                name="rpTrackingAccessEnabled"
                label="Accès au suivi RP"
                defaultChecked={defaultValues.rpTrackingAccessEnabled}
              />
              <SettingRow
                name="chapterWritingEnabled"
                label="Écriture de chapitres"
                defaultChecked={defaultValues.chapterWritingEnabled}
              />
              <SettingRow
                name="bdaReportSubmissionEnabled"
                label="Soumission de rapports BDA"
                defaultChecked={defaultValues.bdaReportSubmissionEnabled}
              />
            </SettingsCard>
            <SettingsCard title="Garde-robe" icon={TShirt}>
              <SettingRow
                name="wardrobeEnabled"
                label="Accès sur Atlas"
                defaultChecked={defaultValues.wardrobeEnabled}
              />
              <div className="flex items-center justify-between gap-4 px-4 py-3.5 sm:px-5">
                <label className="text-sm font-medium" htmlFor="wardrobeLimit">
                  Skins par personnage
                </label>
                <Input
                  type="number"
                  id="wardrobeLimit"
                  name="wardrobeLimit"
                  className="w-24"
                  min={1}
                  max={2147483647}
                  required
                  defaultValue={defaultValues.wardrobeLimit}
                />
              </div>
              <div className="px-4 py-3 sm:px-5">
                <a href="/staff/settings/wardrobe" className="text-sm underline underline-offset-4">
                  Gérer les skins
                </a>
              </div>
            </SettingsCard>
          </div>
          <div hidden={active !== "services"}>
            <ServiceModuleSettings
              key={defaultValues.disabledServiceTypes.join(",")}
              initialDisabledTypes={defaultValues.disabledServiceTypes}
              isSaving={isPending}
            />
          </div>
          <div hidden={active !== "pages"}>
            <SettingsCard title="Visibilité des pages" icon={GlobeHemisphereWest}>
              <SettingRow
                name="publicNewsEnabled"
                label="Actualités"
                detail="/news"
                defaultChecked={defaultValues.publicNewsEnabled ?? true}
              />
              <SettingRow
                name="publicRulesEnabled"
                label="Règlement"
                detail="/rules"
                defaultChecked={defaultValues.publicRulesEnabled ?? true}
              />
              <SettingRow
                name="publicLoreEnabled"
                label="Univers et lore"
                detail="/lore"
                defaultChecked={defaultValues.publicLoreEnabled ?? true}
              />
              <SettingRow
                name="publicGalleryEnabled"
                label="Galerie"
                detail="/gallery"
                defaultChecked={defaultValues.publicGalleryEnabled ?? true}
              />
            </SettingsCard>
          </div>
          <div hidden={active !== "gallery"} data-settings-section="gallery">
            <SettingsCard title="Publication des captures" icon={Images}>
              <SettingRow
                name="gallerySubmissionsEnabled"
                label="Autoriser les soumissions"
                defaultChecked={defaultValues.gallerySubmissionsEnabled ?? true}
              />
              <SettingRow
                name="galleryAutoApprove"
                label="Publier automatiquement"
                detail="Les captures sont publiées dès leur soumission, sans validation du staff."
                defaultChecked={defaultValues.galleryAutoApprove ?? false}
              />
              <div className="flex items-center justify-between gap-4 px-4 py-3.5 sm:px-5">
                <label htmlFor="galleryMaxDailyUploads" className="text-sm font-medium">
                  Captures par joueur et par jour
                </label>
                <Input
                  type="number"
                  id="galleryMaxDailyUploads"
                  name="galleryMaxDailyUploads"
                  min={1}
                  max={50}
                  defaultValue={defaultValues.galleryMaxDailyUploads ?? 5}
                  className="w-20 shrink-0"
                />
              </div>
            </SettingsCard>
          </div>
          <div
            hidden={active !== "countdown"}
            data-settings-section="countdown"
            className="space-y-4"
          >
            <SettingsCard title="Compte à rebours" icon={Hourglass}>
              <div className="flex items-center justify-between gap-4 px-4 py-3.5 sm:px-5">
                <label htmlFor="countdownEnabled" className="cursor-pointer text-sm font-medium">
                  Afficher le minuteur sur l’accueil
                </label>
                <Switch
                  id="countdownEnabled"
                  name="countdownEnabled"
                  value="true"
                  checked={countdownEnabled}
                  onCheckedChange={setCountdownEnabled}
                />
              </div>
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
                      {datePresets.map(({ id, label }) => (
                        <Button
                          key={id}
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setPreset(id)}
                        >
                          {label}
                        </Button>
                      ))}
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <Input
                        type="date"
                        aria-label="Date d’échéance"
                        value={datePart}
                        onChange={(e) => setDatePart(e.target.value)}
                      />
                      <Input
                        type="time"
                        aria-label="Heure d’échéance"
                        value={timePart}
                        onChange={(e) => setTimePart(e.target.value)}
                      />
                    </div>
                  </div>
                </CardContent>
              ) : null}
            </SettingsCard>
            <SettingsCard title="Présentation de l’accueil" icon={Article}>
              <CardContent className="space-y-4 p-4 sm:p-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="countdownBadgeText"
                      className="text-muted-foreground text-xs font-medium"
                    >
                      En-tête éditorial
                    </label>
                    <Input
                      type="text"
                      id="countdownBadgeText"
                      name="countdownBadgeText"
                      defaultValue={
                        defaultValues.countdownBadgeText || "Hyori RP — Lancement Officiel"
                      }
                      placeholder="Hyori RP — Lancement Officiel"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="countdownTitle"
                      className="text-muted-foreground text-xs font-medium"
                    >
                      Titre principal
                    </label>
                    <Input
                      type="text"
                      id="countdownTitle"
                      name="countdownTitle"
                      defaultValue={
                        defaultValues.countdownTitle || "Lancement Officiel de Hyori RP"
                      }
                      placeholder="Lancement Officiel de Hyori RP"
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
                    <Input
                      type="text"
                      id="countdownSubtitle"
                      name="countdownSubtitle"
                      defaultValue={
                        defaultValues.countdownSubtitle ??
                        "Le compte à rebours est lancé. Préparez-vous à entrer dans l'histoire."
                      }
                      placeholder="Sous-titre"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="countdownDiscordUrl"
                      className="text-muted-foreground text-xs font-medium"
                    >
                      Lien d&apos;invitation Discord
                    </label>
                    <Input
                      type="url"
                      id="countdownDiscordUrl"
                      name="countdownDiscordUrl"
                      defaultValue={defaultValues.countdownDiscordUrl || "https://discord.gg/hyori"}
                      placeholder="https://discord.gg/hyori"
                    />
                  </div>
                </div>
              </CardContent>
            </SettingsCard>
            <SettingsCard title="Vidéo d’arrière-plan" icon={VideoCamera}>
              <CardContent className="p-4 sm:p-5">
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-muted-foreground text-xs font-medium">
                      Source de la vidéo
                    </span>

                    <div className="bg-muted inline-flex rounded-md border p-0.5 text-xs">
                      <button
                        type="button"
                        aria-pressed={videoType === "URL"}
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
                        aria-pressed={videoType === "FILE"}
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
                      <Input
                        type="url"
                        aria-label="Adresse de la vidéo"
                        value={videoUrl}
                        onChange={(e) => setVideoUrl(e.target.value)}
                        placeholder="https://www.youtube.com/watch?v=... ou lien direct .mp4"
                      />
                      {videoUrl && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label="Retirer la vidéo"
                          onClick={() => setVideoUrl("")}
                        >
                          <Trash className="text-destructive size-4" />
                        </Button>
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-3">
                      <label className="has-focus-visible:ring-ring border-input bg-muted/30 hover:bg-muted/50 flex cursor-pointer items-center gap-2 rounded-md border border-dashed px-4 py-2 text-xs font-medium transition-colors has-focus-visible:ring-2">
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
                        <div className="text-muted-foreground flex min-w-0 items-center gap-2 text-xs">
                          <Check className="size-3.5 text-emerald-500" />
                          <span className="min-w-0 truncate">{videoUrl}</span>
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
                    <div className="relative aspect-video w-full max-w-lg overflow-hidden rounded-md border bg-black">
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
            </SettingsCard>
          </div>
          <div
            hidden={active !== "minecraft"}
            data-settings-section="minecraft"
            className="space-y-4"
          >
            <SettingsCard title="Connexion au serveur" icon={HardDrives}>
              <CardContent className="space-y-4 p-4 sm:p-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="minecraftServerAddress"
                      className="text-muted-foreground text-xs font-medium"
                    >
                      Adresse du serveur (IP ou domaine)
                    </label>
                    <Input
                      type="text"
                      id="minecraftServerAddress"
                      name="minecraftServerAddress"
                      defaultValue={defaultValues.minecraftServerAddress}
                      placeholder="auth.hyori-rp.fr"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="minecraftServerVersion"
                      className="text-muted-foreground text-xs font-medium"
                    >
                      Version recommandée
                    </label>
                    <Input
                      type="text"
                      id="minecraftServerVersion"
                      name="minecraftServerVersion"
                      defaultValue={defaultValues.minecraftServerVersion}
                      placeholder="1.21.11"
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
                    <span className="border-input bg-muted text-muted-foreground flex h-9 items-center rounded-l-md border border-r-0 px-3 text-sm">
                      /
                    </span>
                    <Input
                      type="text"
                      id="minecraftAuthCommand"
                      name="minecraftAuthCommand"
                      defaultValue={defaultValues.minecraftAuthCommand}
                      placeholder="auth"
                      className="rounded-l-none"
                    />
                  </div>
                </div>
              </CardContent>
            </SettingsCard>
            <SettingsCard title="Skins des joueurs" icon={ArrowsClockwise}>
              <CardContent className="px-4 pb-4 sm:px-5">
                <div className="flex flex-col gap-3 pt-4">
                  <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex flex-col">
                      <span className="text-sm font-medium">Synchronisation des skins</span>
                      <span className="text-muted-foreground text-xs">
                        La synchronisation s’effectue toutes les heures. Vous pouvez aussi la lancer
                        manuellement.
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
            </SettingsCard>
          </div>
          <div hidden={active !== "retention"} data-settings-section="retention">
            <SettingsCard title="Seuils de détection" icon={Pulse}>
              {retentionFields.map(({ name, label, description, min, max, fallback, unit }) => (
                <div
                  key={name}
                  className="grid items-center gap-3 px-4 py-3.5 sm:grid-cols-[1fr_7.5rem] sm:gap-6 sm:px-5"
                >
                  <div>
                    <label htmlFor={name} className="text-sm font-medium">
                      {label}
                    </label>
                    <p
                      id={name + "-hint"}
                      className="text-muted-foreground mt-0.5 text-xs leading-relaxed"
                    >
                      {description}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Input
                      id={name}
                      type="number"
                      name={name}
                      min={min}
                      max={max}
                      aria-describedby={name + "-hint " + name + "-unit"}
                      defaultValue={defaultValues[name] ?? fallback}
                      className="w-20"
                    />
                    <span id={name + "-unit"} className="text-muted-foreground text-xs">
                      {unit}
                    </span>
                  </div>
                </div>
              ))}
            </SettingsCard>
          </div>
          <div className="bg-background/95 sticky bottom-0 z-10 mt-4 flex flex-wrap items-center justify-between gap-3 border-t py-3 backdrop-blur">
            {lastUpdatedFormatted && (
              <span className="text-muted-foreground inline-flex items-center gap-2 text-xs">
                <ClockCounterClockwise aria-hidden className="size-4 shrink-0" /> Dernière
                sauvegarde globale le {lastUpdatedFormatted}
              </span>
            )}
            <Button type="submit" className="ml-auto" disabled={isPending || isUploadingVideo}>
              <FloppyDisk />
              {isPending ? "Enregistrement…" : "Enregistrer les paramètres"}
            </Button>
          </div>
        </form>
        <div hidden={active !== "gallery"} className="mt-5">
          <GalleryCategoryManager initialCategories={initialGalleryCategories} />
        </div>
        <div hidden={active !== "discord"}>
          <DiscordSettingsTab initialTemplates={initialDiscordTemplates} />
        </div>
        <div hidden={active !== "tickets"}>
          <TicketsSettingsTab
            initialCategories={initialTicketCategories}
            onOpenDiscord={() => selectSection("discord")}
          />
        </div>
      </section>
    </div>
  );
}

const datePresets = [
  { id: "tonight", label: "Ce soir (20h)" },
  { id: "tomorrow", label: "Demain (18h)" },
  { id: "weekend", label: "Ce samedi (18h)" },
  { id: "in3days", label: "+3 jours" },
  { id: "in1week", label: "+1 semaine" },
] as const;

const retentionFields = [
  {
    name: "retentionGhostDays",
    label: "Nouveau fantôme",
    description: "Délai après la validation de la whitelist sans première connexion.",
    min: 1,
    max: 60,
    fallback: 7,
    unit: "jours",
  },
  {
    name: "retentionEstablishedHours",
    label: "Joueur établi",
    description:
      "Temps de jeu cumulé à partir duquel les alertes d’absence et de décrochage s’appliquent.",
    min: 1,
    max: 500,
    fallback: 10,
    unit: "h",
  },
  {
    name: "retentionDropPercentage",
    label: "Décrochage sévère",
    description:
      "Baisse du temps de jeu sur les sept derniers jours par rapport aux sept jours précédents.",
    min: 10,
    max: 95,
    fallback: 50,
    unit: "%",
  },
  {
    name: "retentionAbsenceDays",
    label: "Absence anormale",
    description: "Durée sans connexion avant de signaler l’absence d’un joueur établi.",
    min: 1,
    max: 90,
    fallback: 7,
    unit: "jours",
  },
  {
    name: "retentionInactiveDays",
    label: "Inactivité confirmée",
    description: "Durée sans connexion avant de classer un joueur whitelisté comme inactif.",
    min: 7,
    max: 365,
    fallback: 14,
    unit: "jours",
  },
] as const;

function SettingsCard({
  title,
  icon: Icon,
  children,
}: {
  title: string;
  icon: Icon;
  children: React.ReactNode;
}) {
  return (
    <Card className="gap-0 p-0">
      <div className="bg-muted/25 flex items-center gap-3 border-b px-4 py-3 sm:px-5">
        <span className="bg-primary/8 text-primary flex size-8 shrink-0 items-center justify-center rounded-md">
          <Icon aria-hidden weight="duotone" className="size-5" />
        </span>
        <h3 className="font-heading text-lg font-semibold">{title}</h3>
      </div>
      <div className="divide-y">{children}</div>
    </Card>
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
  const enabledCount = serviceDefinitions.filter(
    ({ type }) => !disabledTypes.includes(type)
  ).length;

  return (
    <SettingsCard title="Demandes de services" icon={Storefront}>
      <div className="flex flex-wrap items-center justify-between gap-3 p-4">
        <span className="text-sm font-medium" aria-live="polite">
          {enabledCount} / {serviceDefinitions.length} services ouverts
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
    </SettingsCard>
  );
}

function SettingRow({
  name,
  label,
  detail,
  defaultChecked = false,
}: {
  name: string;
  label: string;
  detail?: string;
  defaultChecked?: boolean;
}) {
  const [checked, setChecked] = useState(defaultChecked);
  return (
    <div className="hover:bg-muted/25 relative flex items-center justify-between gap-4 px-4 py-3.5 transition-colors sm:px-5">
      <div>
        <label
          htmlFor={name}
          className="cursor-pointer text-sm font-medium after:absolute after:inset-0"
        >
          {label}
        </label>
        {detail && (
          <p id={name + "-hint"} className="text-muted-foreground text-xs">
            {detail}
          </p>
        )}
      </div>
      <Switch
        id={name}
        aria-describedby={detail ? name + "-hint" : undefined}
        name={name}
        value="true"
        checked={checked}
        onCheckedChange={setChecked}
        className="relative"
      />
    </div>
  );
}
