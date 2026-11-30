"use server";

import { getCurrentUser } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { getUnreadTickets } from "@/lib/ticket-access";
import {
  getPlayerUnreadServiceRequestCount,
  getUnreadServiceRequests,
} from "@/lib/service-request-access";
import { backlogRoles, galleryRoles, rpTrackingStaffRoles } from "@/lib/navigation";
import { getRpTrackingStates } from "@/lib/services/rp-tracking-service";
import { getPendingGroupRpTrackingCount } from "@/lib/services/group-rp-tracking-service";
import {
  BacklogStatus,
  BdaReportStatus,
  CharacterStatus,
  ConversationType,
  GalleryStatus,
  InterviewBookingStatus,
  RegistrationStatus,
  Role,
  TicketCategory,
  TicketStatus,
} from "@/lib/generated/prisma/enums";

export async function getPlayerBadgeCounts(userId: string): Promise<Record<string, number>> {
  const [activeSheet, userActiveTickets, unreadServicesCount] = await Promise.all([
    prisma.characterSheet.findFirst({
      where: { playerId: userId, status: CharacterStatus.ACTIVE },
      orderBy: { createdAt: "desc" },
      include: {
        _count: {
          select: { comments: true },
        },
      },
    }),
    prisma.ticket.findMany({
      where: {
        OR: [
          { playerId: userId },
          {
            conversation: {
              members: {
                some: {
                  userId,
                },
              },
            },
            category: { not: TicketCategory.TECHNIQUE },
            categoryName: { notIn: ["Technique", "Ticket technique"] },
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
        status: { not: TicketStatus.ARCHIVED },
      },
      select: {
        id: true,
        conversation: {
          select: {
            members: {
              where: { userId },
              select: { lastReadAt: true, joinedAt: true },
            },
            messages: {
              where: {
                deletedAt: null,
                authorId: { not: userId },
              },
              orderBy: { createdAt: "desc" },
              take: 1,
              select: { createdAt: true },
            },
          },
        },
      },
    }),
    getPlayerUnreadServiceRequestCount(userId),
  ]);

  const characterSheet =
    activeSheet ??
    (await prisma.characterSheet.findFirst({
      where: { playerId: userId },
      orderBy: { createdAt: "desc" },
      include: {
        _count: {
          select: { comments: true },
        },
      },
    }));

  const staffCommentsCount = characterSheet?.hasUnreadFeedback ? characterSheet._count.comments : 0;

  const unreadTicketsCount = userActiveTickets.filter((t) => {
    const member = t.conversation.members[0];
    const lastMessage = t.conversation.messages[0];
    if (!lastMessage) return false;
    const readThreshold = member?.lastReadAt ?? member?.joinedAt ?? new Date(0);
    return lastMessage.createdAt > readThreshold;
  }).length;

  const userRpConversations = await prisma.conversation.findMany({
    where: {
      type: ConversationType.RP_TRACKING,
      members: { some: { userId } },
    },
    select: {
      members: {
        where: { userId },
        select: { lastReadAt: true, joinedAt: true },
      },
      messages: {
        where: {
          deletedAt: null,
          authorId: { not: userId },
        },
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { createdAt: true },
      },
    },
  });

  const unreadRpTracking = userRpConversations.filter((conv) => {
    const member = conv.members[0];
    const lastMsg = conv.messages[0];
    if (!lastMsg) return false;
    const threshold = member?.lastReadAt ?? member?.joinedAt ?? new Date(0);
    return lastMsg.createdAt > threshold;
  }).length;

  return {
    "/player/character-sheet": staffCommentsCount,
    "/player/tickets": unreadTicketsCount,
    "/player/rp-tracking": unreadRpTracking,
    "/player/services": unreadServicesCount,
  };
}

export async function getStaffBadgeCounts(
  userId: string,
  role: Role
): Promise<Record<string, number>> {
  const [
    unreadTickets,
    unreadBdaReportsCount,
    atlasPlayersCount,
    registeredInterviewBookingsCount,
    assignedBacklogTasksCount,
    pendingRpTrackingCount,
    pendingGalleryCount,
    unreadServiceRequests,
  ] = await Promise.all([
    getUnreadTickets({ id: userId, role }),
    role === Role.ADMIN
      ? prisma.bdaReport.count({
          where: { status: BdaReportStatus.UNREAD },
        })
      : 0,
    prisma.user.count({
      where: {
        registrationStatus: {
          notIn: [RegistrationStatus.NEW, RegistrationStatus.REJECTED],
        },
      },
    }),
    prisma.interviewBooking.count({
      where: {
        status: InterviewBookingStatus.REGISTERED,
        slot: {
          startsAt: { gte: new Date() },
        },
      },
    }),
    backlogRoles.includes(role)
      ? prisma.backlogTask.count({
          where: {
            assigneeId: userId,
            archivedAt: null,
            status: { not: BacklogStatus.DONE },
          },
        })
      : 0,
    rpTrackingStaffRoles.includes(role)
      ? Promise.all([
          getRpTrackingStates().then((res) => res.counts.pending),
          getPendingGroupRpTrackingCount(),
        ]).then(([playerPending, groupPending]) => playerPending + groupPending)
      : 0,
    galleryRoles.includes(role)
      ? prisma.galleryItem.count({
          where: { status: GalleryStatus.PENDING },
        })
      : 0,
    getUnreadServiceRequests({ id: userId, role }),
  ]);

  return {
    "/staff/tickets": unreadTickets.length,
    "/staff/bda-reports": unreadBdaReportsCount,
    "/staff/atlas": atlasPlayersCount,
    "/staff/interview-slots": registeredInterviewBookingsCount,
    "/staff/backlog": assignedBacklogTasksCount,
    "/staff/rp-tracking": pendingRpTrackingCount,
    "/staff/gallery": pendingGalleryCount,
    "/staff/services": unreadServiceRequests.length,
  };
}

export async function getSidebarBadgeCountsAction(): Promise<Record<string, number>> {
  const user = await getCurrentUser();
  if (!user) return {};

  const playerCounts = await getPlayerBadgeCounts(user.id);
  if (user.role === Role.PLAYER) {
    return playerCounts;
  }

  const staffCounts = await getStaffBadgeCounts(user.id, user.role);
  return {
    ...playerCounts,
    ...staffCounts,
  };
}
