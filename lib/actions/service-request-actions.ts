"use server";

import { revalidatePath } from "next/cache";

import { requireActivePlayer, requireRole } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { serviceStaffRoles } from "@/lib/navigation";
import {
  getEnabledPlayerServiceTypes,
  hasPlayerServiceAccess,
  isServiceEnabledForPlayers,
} from "@/lib/service-request-access";
import { serializeConversationMessage } from "@/lib/conversation";
import { publish } from "@/lib/services/conversation-events";
import {
  getAtlasBaseUrl,
  notifyPlayerTicketMessage,
  notifyTicketCreated,
} from "@/lib/services/discord-bot-service";
import { getChannelNotificationConfig } from "@/lib/services/discord-template-service";
import {
  ConversationType,
  MessageAuthorType,
  Role,
  ServiceRequestStatus,
  ServiceType,
} from "@/lib/generated/prisma/enums";
import {
  SERVICE_STATUS_NOTE_MAX_LENGTH,
  SERVICE_TITLE_MAX_LENGTH,
  getPlayerServiceFormFields,
  getServiceDefinition,
  getServiceDetailEntries,
  getServiceFieldMaxLength,
  isServiceRequestClosed,
  isServiceType,
  materialCounterOptions,
  openServiceStatuses,
  serviceStatusLabels,
  serviceTypeLabels,
  serviceTypeShortLabels,
} from "@/lib/service-requests";

const BOT_DESCRIPTION_MAX_LENGTH = 2000;

export interface CreateServiceRequestInput {
  type: string;
  title: string;
  details: Record<string, string>;
}

function revalidateServicePaths(requestId?: string) {
  revalidatePath("/player");
  revalidatePath("/player/services");
  revalidatePath("/staff/services");
  if (requestId) {
    revalidatePath(`/player/services/${requestId}`);
    revalidatePath(`/staff/services/${requestId}`);
  }
}

function getDisplayName(user: {
  minecraftUsername: string | null;
  discordDisplayName?: string | null;
  discordUsername?: string | null;
}): string {
  return user.minecraftUsername ?? user.discordDisplayName ?? user.discordUsername ?? "un joueur";
}

/** Staff autorisé : la demande inaccessible est indiscernable d'une demande inexistante. */
async function findServiceRequestAsStaff(requestId: string) {
  const staffUser = await requireRole(serviceStaffRoles);
  const request = await prisma.serviceRequest.findUnique({ where: { id: requestId } });
  return { staffUser, request };
}

/**
 * MP Discord au joueur, seulement si ce message est son premier non lu (anti-spam,
 * même logique que les tickets). Le bot réutilise le gabarit « message de ticket ».
 */
async function notifyPlayerOfServiceMessage({
  type,
  requestId,
  requestTitle,
  conversationId,
  playerId,
  newMessageId,
  preview,
}: {
  type: ServiceType;
  requestId: string;
  requestTitle: string;
  conversationId: string;
  playerId: string;
  newMessageId: string;
  preview: string | null;
}): Promise<void> {
  try {
    const member = await prisma.conversationMember.findUnique({
      where: { conversationId_userId: { conversationId, userId: playerId } },
      include: { user: { select: { discordId: true } } },
    });
    if (!member?.user.discordId) return;

    const lastReadThreshold = member.lastReadAt ?? member.joinedAt;
    const priorUnreadMessage = await prisma.conversationMessage.findFirst({
      where: {
        conversationId,
        id: { not: newMessageId },
        deletedAt: null,
        authorId: { not: playerId },
        createdAt: { gt: lastReadThreshold },
      },
      select: { id: true },
    });
    if (priorUnreadMessage) return;
    if (!(await isServiceEnabledForPlayers(type))) return;

    await notifyPlayerTicketMessage({
      discordId: member.user.discordId,
      ticketId: requestId,
      ticketSubject: `Service : ${requestTitle}`,
      authorName: "L'équipe staff",
      messagePreview: preview,
      customTicketUrl: `${getAtlasBaseUrl()}/player/services/${requestId}`,
    });
  } catch (err) {
    console.warn("[ServiceNotification] Échec de la notification Discord :", err);
  }
}

/**
 * Annonce une nouvelle demande dans le salon staff (modèle « SERVICE_CREATED » des paramètres
 * Discord). Sans salon renseigné, repli sur le salon des tickets RP. Le bot réutilise l'embed
 * « nouveau ticket ».
 */
async function notifyStaffOfNewServiceRequest({
  requestId,
  type,
  title,
  details,
  author,
}: {
  requestId: string;
  type: ServiceType;
  title: string;
  details: Record<string, string>;
  author: {
    discordId: string;
    discordAvatarUrl: string | null;
    minecraftUsername: string | null;
    discordDisplayName: string;
    discordUsername: string;
  };
}): Promise<void> {
  try {
    const serviceConfig = await getChannelNotificationConfig("SERVICE_CREATED");
    if (!serviceConfig.enabled) return;

    let { channelId, mentionRoleId } = serviceConfig;
    if (!channelId) {
      const fallback = await getChannelNotificationConfig("TICKET_RP_CREATED");
      channelId = fallback.channelId;
      mentionRoleId = mentionRoleId ?? fallback.mentionRoleId;
    }
    if (!channelId) return;

    const summary = getServiceDetailEntries(type, details)
      .map((entry) => `**${entry.label}** : ${entry.value}`)
      .join("\n");
    const description =
      summary.length > BOT_DESCRIPTION_MAX_LENGTH
        ? `${summary.slice(0, BOT_DESCRIPTION_MAX_LENGTH - 1)}…`
        : summary;

    await notifyTicketCreated({
      channelId,
      mentionRoleId,
      discordId: author.discordId,
      avatarUrl: author.discordAvatarUrl,
      ticketId: requestId,
      ticketSubject: title,
      ticketCategory: `Service · ${serviceTypeShortLabels[type]}`,
      authorName: getDisplayName(author).slice(0, 100),
      ticketDescription: description || null,
      customTicketStaffUrl: `${getAtlasBaseUrl()}/staff/services/${requestId}`,
    });
  } catch (err) {
    console.warn("[ServiceNotification] Échec de l'annonce Discord au staff :", err);
  }
}

type ServiceRequestCreationResult = { id: string; error?: never } | { id?: never; error: string };

export async function createServiceRequest(
  input: CreateServiceRequestInput
): Promise<ServiceRequestCreationResult> {
  const player = await requireActivePlayer();
  if (!hasPlayerServiceAccess(player.registrationStatus)) {
    throw new Error("Les services sont réservés aux joueurs whitelistés.");
  }
  return persistServiceRequest(input, player);
}

export async function createStaffServiceRequest(
  input: CreateServiceRequestInput & { playerId: string }
): Promise<ServiceRequestCreationResult> {
  const staff = await requireRole(serviceStaffRoles);
  const player = await prisma.user.findUnique({
    where: { id: input.playerId },
    select: {
      id: true,
      registrationStatus: true,
      discordId: true,
      discordAvatarUrl: true,
      discordDisplayName: true,
      discordUsername: true,
      minecraftUsername: true,
    },
  });
  if (!player || !hasPlayerServiceAccess(player.registrationStatus)) {
    return { error: "Sélectionne un joueur whitelisté." };
  }
  return persistServiceRequest(input, player, staff);
}

async function persistServiceRequest(
  input: CreateServiceRequestInput,
  player: Parameters<typeof notifyStaffOfNewServiceRequest>[0]["author"] & { id: string },
  staff?: { id: string }
): Promise<ServiceRequestCreationResult> {
  const type = input.type;
  if (!isServiceType(type)) {
    throw new Error("Type de service inconnu.");
  }
  if (!(await isServiceEnabledForPlayers(type))) {
    return { error: "Ce service est actuellement désactivé." };
  }

  const definition = getServiceDefinition(type);
  const title = typeof input.title === "string" ? input.title.trim() : "";
  if (!title) {
    throw new Error(`${definition.titleLabel} : champ requis.`);
  }
  if (title.length > SERVICE_TITLE_MAX_LENGTH) {
    throw new Error(`${definition.titleLabel} : ${SERVICE_TITLE_MAX_LENGTH} caractères maximum.`);
  }

  const rawDetails = input.details && typeof input.details === "object" ? input.details : {};
  const details: Record<string, string> = {};
  for (const field of getPlayerServiceFormFields(definition)) {
    const raw = rawDetails[field.key];
    const value = typeof raw === "string" ? raw.trim() : "";
    if (!value) {
      if (field.required) {
        throw new Error(`${field.label} : champ requis.`);
      }
      continue;
    }
    if (value.length > getServiceFieldMaxLength(field)) {
      throw new Error(`${field.label} : ${getServiceFieldMaxLength(field)} caractères maximum.`);
    }
    if (field.kind === "choice" && !field.options?.some((option) => option.value === value)) {
      throw new Error(`${field.label} : choix invalide.`);
    }
    details[field.key] = value;
  }

  const now = new Date();
  const notifyPlayer = staff !== undefined && staff.id !== player.id;
  const openingMessage = staff
    ? `Demande créée par l’équipe staff pour ${getDisplayName(player)} (${serviceTypeLabels[type]}).`
    : `Demande créée par ${getDisplayName(player)} (${serviceTypeLabels[type]}). Le staff te répond ici.`;
  const request = await prisma.serviceRequest.create({
    data: {
      player: { connect: { id: player.id } },
      type,
      title,
      details,
      lastMessageAt: now,
      conversation: {
        create: {
          type: ConversationType.SERVICE,
          members: {
            create: {
              userId: player.id,
              // Pour une ouverture par le staff, le message doit apparaître comme non lu.
              lastReadAt: notifyPlayer ? new Date(now.getTime() - 1) : now,
            },
          },
          reads: staff ? { create: { userId: staff.id, lastReadAt: now } } : undefined,
          messages: {
            create: {
              authorType: MessageAuthorType.SYSTEM,
              authorId: staff?.id,
              body: openingMessage,
              createdAt: now,
            },
          },
        },
      },
    },
    select: {
      id: true,
      conversationId: true,
      conversation: { select: { messages: { select: { id: true }, take: 1 } } },
    },
  });

  if (notifyPlayer) {
    void notifyPlayerOfServiceMessage({
      type,
      requestId: request.id,
      requestTitle: title,
      conversationId: request.conversationId,
      playerId: player.id,
      newMessageId: request.conversation.messages[0].id,
      preview: openingMessage,
    });
  } else if (!staff) {
    void notifyStaffOfNewServiceRequest({
      requestId: request.id,
      type,
      title,
      details,
      author: player,
    });
  }

  revalidateServicePaths();
  revalidatePath("/staff");

  return { id: request.id };
}

export async function sendServiceRequestMessage(
  requestId: string,
  body?: string,
  imageUrl?: string
): Promise<{ success: boolean; error?: string }> {
  const user = await requireActivePlayer();

  const trimmedBody = body?.trim();
  if (!trimmedBody && !imageUrl) {
    return { success: false, error: "Le message ne peut pas être vide." };
  }

  const request = await prisma.serviceRequest.findUnique({
    where: { id: requestId, type: { in: await getEnabledPlayerServiceTypes() } },
    include: { conversation: { include: { members: true } } },
  });
  if (!request || !request.conversation.members.some((m) => m.userId === user.id)) {
    return { success: false, error: "Demande introuvable." };
  }
  if (isServiceRequestClosed(request.status)) {
    return { success: false, error: "Cette demande est close. Les réponses sont fermées." };
  }

  const message = await prisma.$transaction(async (tx) => {
    const newMessage = await tx.conversationMessage.create({
      data: {
        conversationId: request.conversationId,
        authorType: MessageAuthorType.PLAYER,
        authorId: user.id,
        body: trimmedBody || null,
        imageUrl: imageUrl ?? null,
      },
      include: { author: true },
    });

    await tx.serviceRequest.update({
      where: { id: requestId },
      data: { lastMessageAt: newMessage.createdAt },
    });

    await tx.conversationMember.updateMany({
      where: { conversationId: request.conversationId, userId: user.id },
      data: { lastReadAt: newMessage.createdAt },
    });

    return newMessage;
  });

  publish(request.conversationId, serializeConversationMessage(message));
  revalidateServicePaths(requestId);

  return { success: true };
}

export async function sendStaffServiceRequestMessage(
  requestId: string,
  body?: string,
  imageUrl?: string
): Promise<{ success: boolean; error?: string }> {
  const trimmedBody = body?.trim();
  if (!trimmedBody && !imageUrl) {
    return { success: false, error: "Le message ne peut pas être vide." };
  }

  const { staffUser, request } = await findServiceRequestAsStaff(requestId);
  if (!request) {
    return { success: false, error: "Demande introuvable." };
  }
  if (isServiceRequestClosed(request.status)) {
    return { success: false, error: "Cette demande est close. Les réponses sont fermées." };
  }

  const message = await prisma.$transaction(async (tx) => {
    const newMessage = await tx.conversationMessage.create({
      data: {
        conversationId: request.conversationId,
        authorType: MessageAuthorType.STAFF,
        authorId: staffUser.id,
        body: trimmedBody || null,
        imageUrl: imageUrl ?? null,
      },
      include: { author: true },
    });

    // Première réponse du staff : la demande passe « En cours » et est attribuée.
    await tx.serviceRequest.update({
      where: { id: requestId },
      data: {
        lastMessageAt: newMessage.createdAt,
        ...(request.status === ServiceRequestStatus.PENDING
          ? { status: ServiceRequestStatus.IN_PROGRESS }
          : {}),
        ...(request.handledById ? {} : { handledById: staffUser.id }),
      },
    });

    await tx.conversationRead.upsert({
      where: {
        conversationId_userId: { conversationId: request.conversationId, userId: staffUser.id },
      },
      create: {
        conversationId: request.conversationId,
        userId: staffUser.id,
        lastReadAt: newMessage.createdAt,
      },
      update: { lastReadAt: newMessage.createdAt },
    });

    return newMessage;
  });

  publish(request.conversationId, serializeConversationMessage(message, true));

  notifyPlayerOfServiceMessage({
    type: request.type,
    requestId: request.id,
    requestTitle: request.title,
    conversationId: request.conversationId,
    playerId: request.playerId,
    newMessageId: message.id,
    preview: message.body ? message.body : message.imageUrl ? "[Image partagée]" : null,
  }).catch(() => {});

  revalidateServicePaths(requestId);

  return { success: true };
}

export async function assignMaterialCounter(
  requestId: string,
  counter: string
): Promise<{ error?: string }> {
  const { request } = await findServiceRequestAsStaff(requestId);
  if (!request || request.type !== ServiceType.MATERIAL_ORDER) {
    return { error: "Commande de matériaux introuvable." };
  }
  if (!materialCounterOptions.some(({ value }) => value === counter)) {
    return { error: "Comptoir invalide." };
  }

  const details = request.details;
  const existingDetails =
    details && typeof details === "object" && !Array.isArray(details) ? details : {};
  const { count } = await prisma.serviceRequest.updateMany({
    where: { id: requestId, status: { in: openServiceStatuses } },
    data: { details: { ...existingDetails, assignedCounter: counter } },
  });
  if (!count) return { error: "Cette commande est close." };

  revalidateServicePaths(requestId);
  return {};
}

export async function updateServiceRequestStatus(
  requestId: string,
  status: ServiceRequestStatus,
  note?: string
): Promise<void> {
  const { staffUser, request } = await findServiceRequestAsStaff(requestId);
  if (!request) throw new Error("Demande introuvable.");

  if (!Object.values(ServiceRequestStatus).includes(status)) {
    throw new Error("Statut invalide.");
  }
  if (status === ServiceRequestStatus.CANCELLED) {
    throw new Error("Seul le joueur peut annuler sa demande.");
  }
  if (status === request.status) {
    return;
  }

  const trimmedNote = typeof note === "string" ? note.trim() : "";
  if (trimmedNote.length > SERVICE_STATUS_NOTE_MAX_LENGTH) {
    throw new Error(`La note ne doit pas dépasser ${SERVICE_STATUS_NOTE_MAX_LENGTH} caractères.`);
  }
  if (status === ServiceRequestStatus.REFUSED && trimmedNote.length < 3) {
    throw new Error("Indique la raison du refus (3 caractères minimum).");
  }

  const closing = isServiceRequestClosed(status);
  const now = new Date();
  const systemBody = `Statut : ${serviceStatusLabels[status]}.${trimmedNote ? ` ${trimmedNote}` : ""}`;

  const [, systemMessage] = await prisma.$transaction([
    prisma.serviceRequest.update({
      where: { id: requestId },
      data: {
        status,
        lastMessageAt: now,
        closedAt: closing ? now : null,
        ...(request.handledById ? {} : { handledById: staffUser.id }),
      },
    }),
    prisma.conversationMessage.create({
      data: {
        conversationId: request.conversationId,
        authorId: staffUser.id,
        authorType: MessageAuthorType.SYSTEM,
        body: systemBody,
        createdAt: now,
      },
      include: { author: true },
    }),
  ]);

  publish(request.conversationId, serializeConversationMessage(systemMessage, true));

  if (closing) {
    notifyPlayerOfServiceMessage({
      type: request.type,
      requestId: request.id,
      requestTitle: request.title,
      conversationId: request.conversationId,
      playerId: request.playerId,
      newMessageId: systemMessage.id,
      preview: systemBody,
    }).catch(() => {});
  }

  revalidateServicePaths(requestId);
}

export async function cancelServiceRequest(requestId: string): Promise<void> {
  const user = await requireActivePlayer();

  const request = await prisma.serviceRequest.findUnique({
    where: { id: requestId, type: { in: await getEnabledPlayerServiceTypes() } },
  });
  if (!request || request.playerId !== user.id) {
    throw new Error("Demande introuvable.");
  }
  if (isServiceRequestClosed(request.status)) {
    throw new Error("Cette demande est déjà close.");
  }

  const now = new Date();
  const [, systemMessage] = await prisma.$transaction([
    prisma.serviceRequest.update({
      where: { id: requestId },
      data: { status: ServiceRequestStatus.CANCELLED, closedAt: now, lastMessageAt: now },
    }),
    prisma.conversationMessage.create({
      data: {
        conversationId: request.conversationId,
        authorId: user.id,
        authorType: MessageAuthorType.SYSTEM,
        body: `Demande annulée par ${getDisplayName(user)}.`,
        createdAt: now,
      },
      include: { author: true },
    }),
  ]);

  publish(request.conversationId, serializeConversationMessage(systemMessage));
  revalidateServicePaths(requestId);
}

export async function deleteServiceRequest(requestId: string): Promise<void> {
  await requireRole([Role.ADMIN]);

  const request = await prisma.serviceRequest.findUnique({
    where: { id: requestId },
    select: { id: true, conversationId: true },
  });
  if (!request) {
    throw new Error("Demande introuvable.");
  }

  await prisma.$transaction(async (tx) => {
    await tx.serviceRequest.delete({ where: { id: requestId } });
    await tx.conversation.delete({ where: { id: request.conversationId } });
  });

  revalidateServicePaths(requestId);
}
