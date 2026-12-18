import "server-only";

import { prisma } from "@/lib/prisma";
import { ConversationType, Role, TicketCategory, TicketStatus } from "@/lib/generated/prisma/enums";
import type { Prisma } from "@/lib/generated/prisma/client";
import { allStaffRoles, rpTrackingStaffRoles, serviceStaffRoles } from "@/lib/navigation";

export interface TicketAccessUser {
  id: string;
  role: Role;
}

const NO_TICKET: Prisma.TicketWhereInput = { id: { in: [] } };

export const technicalTicketRoles: Role[] = [Role.ADMIN, Role.DEVELOPER];

export function hasTechnicalTicketAccess(role: Role): boolean {
  return technicalTicketRoles.includes(role);
}

/**
 * Seuls les administrateurs ont un accès global à tous les tickets sans restriction de catégorie.
 */
export function hasFullTicketAccess(role: Role): boolean {
  return role === Role.ADMIN;
}

/**
 * Vérifie si un ticket est considéré comme spoiler/confidentiel.
 * Obsolète : le concept de spoiler a été supprimé.
 */
export function isTicketSpoiler(): boolean {
  return false;
}

/**
 * Alias de compatibilité pour l'ancien nom de fonction.
 */
export function isTicketSecret(): boolean {
  return false;
}

/**
 * Filtre Prisma des tickets visibles par un membre du staff :
 * - Non-staff : aucun ticket.
 * - ADMIN : tous les tickets.
 * - DEVELOPER : tickets techniques + tickets dont la catégorie autorise le rôle.
 * - Autres rôles du staff : uniquement les tickets non techniques dont la catégorie autorise le rôle,
 *   OU tout ticket auquel le membre du staff a été explicitement ajouté en tant que membre (ex: ticket DEV avec un staff non-dev).
 */
export function ticketAccessWhere(user: TicketAccessUser): Prisma.TicketWhereInput {
  if (!allStaffRoles.includes(user.role)) {
    return NO_TICKET;
  }
  if (user.role === Role.ADMIN) {
    return {};
  }

  const isDev = user.role === Role.DEVELOPER;

  // Si l'utilisateur n'est pas ADMIN ni DEVELOPER, exclusion stricte de tout ticket technique
  const nonTechFilter: Prisma.TicketWhereInput = isDev
    ? {}
    : {
        AND: [
          { category: { not: TicketCategory.TECHNIQUE } },
          { categoryName: { notIn: ["Technique", "Ticket technique"] } },
          {
            OR: [
              { categoryRef: null },
              {
                categoryRef: {
                  slug: { notIn: ["technique", "tech", "dev"] },
                },
              },
            ],
          },
        ],
      };

  const categoryMatchesRole: Prisma.TicketWhereInput = {
    AND: [
      nonTechFilter,
      {
        OR: [
          { categoryRef: { allowedRoles: { has: user.role } } },
          {
            AND: [
              { categoryRef: null },
              // Repli sur categoryName pour les tickets sans référence
              isDev
                ? {}
                : {
                    AND: [
                      { category: { not: TicketCategory.TECHNIQUE } },
                      { categoryName: { notIn: ["Technique", "Ticket technique"] } },
                    ],
                  },
            ],
          },
        ],
      },
    ],
  };

  return {
    OR: [
      categoryMatchesRole,
      {
        conversation: {
          members: {
            some: {
              userId: user.id,
            },
          },
        },
      },
    ],
  };
}

export async function canAccessTicket(user: TicketAccessUser, ticketId: string): Promise<boolean> {
  const count = await prisma.ticket.count({
    where: { AND: [{ id: ticketId }, ticketAccessWhere(user)] },
  });
  return count > 0;
}

export async function canAccessConversationAsStaff(
  user: TicketAccessUser,
  conversationId: string
): Promise<boolean> {
  return (await getAccessibleStaffConversationType(user, conversationId)) !== null;
}

export async function getAccessibleStaffConversationType(
  user: TicketAccessUser,
  conversationId: string
): Promise<ConversationType | null> {
  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    select: { type: true },
  });
  if (!conversation) {
    return null;
  }
  if (conversation.type === ConversationType.RP_TRACKING) {
    return rpTrackingStaffRoles.includes(user.role) ? conversation.type : null;
  }
  if (conversation.type === ConversationType.SERVICE) {
    return serviceStaffRoles.includes(user.role) ? conversation.type : null;
  }
  const count = await prisma.ticket.count({
    where: { AND: [{ conversationId }, ticketAccessWhere(user)] },
  });
  return count > 0 ? conversation.type : null;
}

/**
 * Tickets actifs accessibles ayant une activité postérieure à la dernière lecture du staff
 * (ou jamais ouverts par lui).
 */
export async function getUnreadTickets(
  user: TicketAccessUser
): Promise<{ id: string; conversationId: string }[]> {
  const tickets = await prisma.ticket.findMany({
    where: { AND: [ticketAccessWhere(user), { status: { not: TicketStatus.ARCHIVED } }] },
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

  return tickets
    .filter((ticket) => {
      const read = ticket.conversation.reads[0];
      return !read || ticket.lastMessageAt > read.lastReadAt;
    })
    .map((ticket) => ({ id: ticket.id, conversationId: ticket.conversationId }));
}
