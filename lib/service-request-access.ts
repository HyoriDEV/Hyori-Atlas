import "server-only";

import { cache } from "react";
import type { Prisma } from "@/lib/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { RegistrationStatus, type ServiceType } from "@/lib/generated/prisma/enums";
import { serviceStaffRoles } from "@/lib/navigation";
import { openServiceStatuses, serviceDefinitions } from "@/lib/service-requests";
import type { TicketAccessUser } from "@/lib/ticket-access";

async function readEnabledPlayerServiceTypes(): Promise<ServiceType[]> {
  const settings = await prisma.globalSettings.findUnique({
    where: { id: "global" },
    select: { disabledServiceTypes: true },
  });
  return serviceDefinitions
    .map(({ type }) => type)
    .filter((type) => !settings?.disabledServiceTypes.includes(type));
}

export const getEnabledPlayerServiceTypes = cache(readEnabledPlayerServiceTypes);

export async function isServiceEnabledForPlayers(type: ServiceType): Promise<boolean> {
  return (await readEnabledPlayerServiceTypes()).includes(type);
}

export function hasPlayerServiceAccess(status: RegistrationStatus): boolean {
  return status === RegistrationStatus.WHITELISTED;
}

export function hasServiceStaffAccess(role: TicketAccessUser["role"]): boolean {
  return serviceStaffRoles.includes(role);
}

export function serviceRequestSearchWhere(
  query: string,
  matchingTypes: ServiceType[] = []
): Prisma.ServiceRequestWhereInput {
  if (!query) return {};
  const contains = { contains: query, mode: "insensitive" as const };
  return {
    OR: [
      { title: contains },
      {
        player: {
          OR: [
            { minecraftUsername: contains },
            { discordDisplayName: contains },
            { discordUsername: contains },
          ],
        },
      },
      ...(matchingTypes.length ? [{ type: { in: matchingTypes } }] : []),
    ],
  };
}

/**
 * Demandes ouvertes ayant une activité postérieure à la dernière lecture du staff
 * (ou jamais ouvertes par lui).
 */
export async function getUnreadServiceRequests(
  user: TicketAccessUser
): Promise<{ id: string; conversationId: string }[]> {
  if (!hasServiceStaffAccess(user.role)) {
    return [];
  }

  const requests = await prisma.serviceRequest.findMany({
    where: { status: { in: openServiceStatuses } },
    select: {
      id: true,
      conversationId: true,
      lastMessageAt: true,
      conversation: {
        select: {
          reads: {
            where: { userId: user.id },
            select: { lastReadAt: true },
          },
        },
      },
    },
  });

  return requests
    .filter((request) => {
      const read = request.conversation.reads[0];
      return !read || request.lastMessageAt > read.lastReadAt;
    })
    .map((request) => ({ id: request.id, conversationId: request.conversationId }));
}

/** Nombre de demandes du joueur avec un message d'un autre auteur non lu. */
export async function getPlayerUnreadServiceRequestCount(userId: string): Promise<number> {
  const enabledTypes = await getEnabledPlayerServiceTypes();
  if (!enabledTypes.length) return 0;

  const requests = await prisma.serviceRequest.findMany({
    where: { playerId: userId, type: { in: enabledTypes } },
    select: {
      conversation: {
        select: {
          members: {
            where: { userId },
            select: { lastReadAt: true, joinedAt: true },
          },
          messages: {
            where: { deletedAt: null, authorId: { not: userId } },
            orderBy: { createdAt: "desc" },
            take: 1,
            select: { createdAt: true },
          },
        },
      },
    },
  });

  return requests.filter((request) => {
    const member = request.conversation.members[0];
    const lastMessage = request.conversation.messages[0];
    if (!lastMessage) return false;
    const threshold = member?.lastReadAt ?? member?.joinedAt ?? new Date(0);
    return lastMessage.createdAt > threshold;
  }).length;
}
