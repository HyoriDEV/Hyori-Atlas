"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser, requireActivePlayer } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import {
  ConversationType,
  MessageAuthorType,
  TicketStatus,
  type Role,
  type ServiceType,
} from "@/lib/generated/prisma/enums";
import { serializeConversationMessage } from "@/lib/conversation";
import { publish } from "@/lib/services/conversation-events";
import { getAccessibleStaffConversationType } from "@/lib/ticket-access";
import {
  getEnabledPlayerServiceTypes,
  hasServiceStaffAccess,
  isServiceEnabledForPlayers,
} from "@/lib/service-request-access";

async function canChangeServiceMessage(
  role: Role,
  asStaff: boolean,
  serviceType?: ServiceType
): Promise<boolean> {
  if (asStaff && hasServiceStaffAccess(role)) return true;
  return serviceType !== undefined && (await isServiceEnabledForPlayers(serviceType));
}

export async function editConversationMessage(
  messageId: string,
  body: string,
  asStaff = false
): Promise<void> {
  const user = await requireActivePlayer();

  const trimmedBody = body.trim();
  if (!trimmedBody) {
    throw new Error("Le message ne peut pas être vide.");
  }

  const message = await prisma.conversationMessage.findUnique({
    where: { id: messageId },
    include: {
      conversation: {
        include: {
          ticket: true,
          serviceRequest: { select: { type: true } },
        },
      },
      author: true,
      versions: {
        orderBy: { createdAt: "asc" },
      },
    },
  });

  if (!message) {
    throw new Error("Message introuvable.");
  }

  if (message.deletedAt) {
    throw new Error("Impossible de modifier un message supprimé.");
  }

  if (message.authorType === MessageAuthorType.SYSTEM) {
    throw new Error("Les messages système ne peuvent pas être modifiés.");
  }

  if (message.authorId !== user.id) {
    throw new Error("Tu ne peux modifier que tes propres messages.");
  }
  if (
    message.conversation.type === ConversationType.SERVICE &&
    !(await canChangeServiceMessage(user.role, asStaff, message.conversation.serviceRequest?.type))
  ) {
    throw new Error("Ce service est actuellement désactivé.");
  }

  if (message.conversation.ticket?.status === TicketStatus.ARCHIVED) {
    throw new Error("Ce ticket est archivé.");
  }

  if (message.body === trimmedBody) {
    return;
  }

  const previousVersionCreatedAt =
    message.versions.length === 0 ? message.createdAt : message.updatedAt;

  const updated = await prisma.$transaction(async (tx) => {
    await tx.conversationMessageVersion.create({
      data: {
        messageId: message.id,
        body: message.body,
        createdAt: previousVersionCreatedAt,
      },
    });

    return await tx.conversationMessage.update({
      where: { id: messageId },
      data: { body: trimmedBody },
      include: {
        author: true,
        versions: {
          orderBy: { createdAt: "asc" },
        },
      },
    });
  });

  publish(message.conversationId, {
    type: "UPDATE",
    message: serializeConversationMessage(updated, true),
  });
}

export async function deleteConversationMessage(messageId: string, asStaff = false): Promise<void> {
  const user = await requireActivePlayer();

  const message = await prisma.conversationMessage.findUnique({
    where: { id: messageId },
    include: {
      conversation: {
        include: {
          ticket: true,
          serviceRequest: { select: { type: true } },
        },
      },
      author: true,
      versions: {
        orderBy: { createdAt: "asc" },
      },
    },
  });

  if (!message) {
    throw new Error("Message introuvable.");
  }

  if (message.deletedAt) {
    throw new Error("Ce message est déjà supprimé.");
  }

  if (message.authorType === MessageAuthorType.SYSTEM) {
    throw new Error("Les messages système ne peuvent pas être supprimés.");
  }

  if (message.authorId !== user.id) {
    throw new Error("Tu ne peux supprimer que tes propres messages.");
  }
  if (
    message.conversation.type === ConversationType.SERVICE &&
    !(await canChangeServiceMessage(user.role, asStaff, message.conversation.serviceRequest?.type))
  ) {
    throw new Error("Ce service est actuellement désactivé.");
  }

  if (message.conversation.ticket?.status === TicketStatus.ARCHIVED) {
    throw new Error("Ce ticket est archivé.");
  }

  const deletedAt = new Date();

  await prisma.conversationMessage.update({
    where: { id: messageId },
    data: { deletedAt },
  });

  publish(message.conversationId, {
    type: "DELETE",
    messageId: message.id,
    conversationId: message.conversationId,
    deletedAt: deletedAt.toISOString(),
  });
}

export async function markConversationAsRead(
  conversationId: string,
  asStaff: boolean = false
): Promise<void> {
  const user = await getCurrentUser();
  if (!user) return;

  // Côté joueur, seule une appartenance existante est mise à jour : lire ne crée jamais de membre.
  if (!asStaff) {
    await prisma.conversationMember.updateMany({
      where: {
        conversationId,
        userId: user.id,
        conversation: {
          OR: [
            { type: { not: ConversationType.SERVICE } },
            { serviceRequest: { type: { in: await getEnabledPlayerServiceTypes() } } },
          ],
        },
      },
      data: { lastReadAt: new Date() },
    });
    return;
  }

  const type = await getAccessibleStaffConversationType(user, conversationId);
  if (!type) return;

  const now = new Date();
  await prisma.conversationRead.upsert({
    where: {
      conversationId_userId: {
        conversationId,
        userId: user.id,
      },
    },
    create: {
      conversationId,
      userId: user.id,
      lastReadAt: now,
    },
    update: {
      lastReadAt: now,
    },
  });

  if (type === ConversationType.TICKET) {
    revalidatePath("/staff/tickets");
  } else if (type === ConversationType.SERVICE) {
    revalidatePath("/staff/services");
  }
}
