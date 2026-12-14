"use server";

import { revalidatePath } from "next/cache";

import { requireRole } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { Role } from "@/lib/generated/prisma/enums";
import { updateGlobalSettings } from "@/lib/services/settings-service";
import { serviceDefinitions, serviceModuleFieldName } from "@/lib/service-requests";
import {
  broadcastVillageInvites,
  fetchDiscordVillages,
  type BroadcastVillageInvitesResult,
  type DiscordVillageItem,
} from "@/lib/services/discord-bot-service";

export async function saveGlobalSettingsAction(formData: FormData) {
  const user = await requireRole([Role.ADMIN]);

  const registrationEnabled = formData.get("registrationEnabled") === "true";
  const interviewBookingEnabled = formData.get("interviewBookingEnabled") === "true";
  const ticketCreationEnabled = formData.get("ticketCreationEnabled") === "true";
  const wardrobeLimit = Number(formData.get("wardrobeLimit"));
  if (!Number.isInteger(wardrobeLimit) || wardrobeLimit < 1 || wardrobeLimit > 2147483647)
    throw new Error("La limite de skins doit être un entier positif.");
  const wardrobeEnabled = formData.get("wardrobeEnabled") === "true";
  const rpTrackingAccessEnabled = formData.get("rpTrackingAccessEnabled") === "true";
  const chapterWritingEnabled = formData.get("chapterWritingEnabled") === "true";
  const bdaReportSubmissionEnabled = formData.get("bdaReportSubmissionEnabled") === "true";
  const serviceModuleValues = serviceDefinitions.map(({ type }) => ({
    type,
    value: formData.get(serviceModuleFieldName(type)),
  }));
  const hasServiceModuleValues = serviceModuleValues.some(({ value }) => value !== null);
  if (
    hasServiceModuleValues &&
    serviceModuleValues.some(({ value }) => value !== "true" && value !== "false")
  ) {
    throw new Error("Les paramètres des services sont incomplets.");
  }
  const serviceModuleSettings = hasServiceModuleValues
    ? {
        disabledServiceTypes: serviceModuleValues
          .filter(({ value }) => value === "false")
          .map(({ type }) => type),
      }
    : {};

  const rawAddress = (formData.get("minecraftServerAddress") as string)?.trim();
  const rawVersion = (formData.get("minecraftServerVersion") as string)?.trim();
  const rawCommand = (formData.get("minecraftAuthCommand") as string)?.trim().replace(/^\//, "");

  const minecraftServerAddress = rawAddress || "auth.hyori-rp.fr";
  const minecraftServerVersion = rawVersion || "1.21.11";
  const minecraftAuthCommand = rawCommand ? rawCommand.toLowerCase() : "auth";

  // Compte à rebours & Vidéo
  const countdownEnabled = formData.get("countdownEnabled") === "true";
  const countdownBadgeText =
    (formData.get("countdownBadgeText") as string)?.trim() || "Hyori RP — Lancement Officiel";
  const countdownTitle =
    (formData.get("countdownTitle") as string)?.trim() || "Lancement Officiel de Hyori RP";
  const countdownSubtitle = (formData.get("countdownSubtitle") as string)?.trim() || "";
  const rawTargetDate = (formData.get("countdownTargetDate") as string)?.trim();
  const countdownTargetDate = rawTargetDate ? new Date(rawTargetDate) : null;
  const countdownVideoType = (
    (formData.get("countdownVideoType") as string)?.trim() || "URL"
  ).toUpperCase();
  const countdownVideoUrl = (formData.get("countdownVideoUrl") as string)?.trim() || null;
  const countdownDiscordUrl =
    (formData.get("countdownDiscordUrl") as string)?.trim() || "https://discord.gg/hyori";

  // Pages Publiques
  const publicNewsEnabled = formData.get("publicNewsEnabled") === "true";
  const publicRulesEnabled = formData.get("publicRulesEnabled") === "true";
  const publicLoreEnabled = formData.get("publicLoreEnabled") === "true";
  const publicGalleryEnabled = formData.get("publicGalleryEnabled") === "true";
  const gallerySubmissionsEnabled = formData.get("gallerySubmissionsEnabled") === "true";
  const galleryAutoApprove = formData.get("galleryAutoApprove") === "true";
  const rawMaxDaily = formData.get("galleryMaxDailyUploads");
  const galleryMaxDailyUploads = rawMaxDaily ? parseInt(rawMaxDaily as string, 10) || 5 : 5;

  // Alertes de Rétention & Décrochage
  const rawGhostDays = formData.get("retentionGhostDays");
  const retentionGhostDays = rawGhostDays ? parseInt(rawGhostDays as string, 10) || 7 : 7;
  const rawEstablishedHours = formData.get("retentionEstablishedHours");
  const retentionEstablishedHours = rawEstablishedHours
    ? parseInt(rawEstablishedHours as string, 10) || 10
    : 10;
  const rawDropPercentage = formData.get("retentionDropPercentage");
  const retentionDropPercentage = rawDropPercentage
    ? parseInt(rawDropPercentage as string, 10) || 50
    : 50;
  const rawAbsenceDays = formData.get("retentionAbsenceDays");
  const retentionAbsenceDays = rawAbsenceDays ? parseInt(rawAbsenceDays as string, 10) || 7 : 7;
  const rawInactiveDays = formData.get("retentionInactiveDays");
  const retentionInactiveDays = rawInactiveDays
    ? parseInt(rawInactiveDays as string, 10) || 14
    : 14;

  await updateGlobalSettings(
    {
      registrationEnabled,
      interviewBookingEnabled,
      ticketCreationEnabled,
      wardrobeEnabled,
      wardrobeLimit,
      rpTrackingAccessEnabled,
      chapterWritingEnabled,
      bdaReportSubmissionEnabled,
      ...serviceModuleSettings,
      minecraftServerAddress,
      minecraftServerVersion,
      minecraftAuthCommand,
      publicNewsEnabled,
      publicRulesEnabled,
      publicLoreEnabled,
      publicGalleryEnabled,
      gallerySubmissionsEnabled,
      galleryAutoApprove,
      galleryMaxDailyUploads,
      retentionGhostDays,
      retentionEstablishedHours,
      retentionDropPercentage,
      retentionAbsenceDays,
      retentionInactiveDays,
      ...({
        countdownEnabled,
        countdownBadgeText,
        countdownTitle,
        countdownSubtitle,
        countdownTargetDate,
        countdownVideoType,
        countdownVideoUrl,
        countdownDiscordUrl,
      } as Record<string, unknown>),
    },
    user.id
  );

  revalidatePath("/", "layout");
  revalidatePath("/news");
  revalidatePath("/rules");
  revalidatePath("/lore");
  revalidatePath("/gallery");
  revalidatePath("/staff/settings");
  revalidatePath("/staff/statistics");

  return { success: true };
}

export interface DiscordTemplateInput {
  id: string;
  enabled: boolean;
  channelId?: string | null;
  roleId?: string | null;
}

export async function saveDiscordTemplatesAction(
  templates: DiscordTemplateInput[]
): Promise<{ success: boolean; error?: string }> {
  try {
    const user = await requireRole([Role.ADMIN]);

    for (const item of templates) {
      await prisma.discordNotificationTemplate.upsert({
        where: { id: item.id },
        create: {
          id: item.id,
          enabled: item.enabled,
          channelId: item.channelId?.trim() || null,
          roleId: item.roleId?.trim() || null,
          updatedById: user.id,
        },
        update: {
          enabled: item.enabled,
          channelId: item.channelId?.trim() || null,
          roleId: item.roleId?.trim() || null,
          updatedById: user.id,
        },
      });
    }

    revalidatePath("/staff/settings");
    return { success: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Erreur lors de la sauvegarde des modèles";
    return { success: false, error: message };
  }
}

/**
 * Action staff pour envoyer en un clic un MP Discord via HyoriBot à tous les joueurs whitelistés
 * avec le lien d'invitation vers le serveur Discord de leur village selon leur classe.
 */
export async function broadcastVillageInvitesAction(): Promise<BroadcastVillageInvitesResult> {
  await requireRole([Role.ADMIN]);
  return broadcastVillageInvites();
}

/**
 * Action staff pour récupérer les villages et leurs liens d'invitation configurés côté bot Discord.
 */
export async function getDiscordVillagesAction(): Promise<{
  success: boolean;
  villages: DiscordVillageItem[];
  error?: string;
}> {
  await requireRole([Role.ADMIN]);
  return fetchDiscordVillages();
}
