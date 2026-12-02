import type {
  ConversationMessage,
  ConversationMessageVersion,
  User,
} from "@/lib/generated/prisma/client";
import { MessageAuthorType, type ServiceType } from "@/lib/generated/prisma/enums";
import { serviceTypeLabels } from "@/lib/service-requests";
import type { SerializedConversationMessage } from "@/lib/services/conversation-events";

export function serializeConversationMessage(
  message: ConversationMessage & {
    author: Pick<User, "minecraftUsername" | "discordDisplayName" | "discordAvatarUrl"> | null;
    versions?: ConversationMessageVersion[];
  },
  isStaff: boolean = false,
  viewerId?: string
): SerializedConversationMessage {
  const isEdited = (message.versions && message.versions.length > 0) || false;
  const isOwn = Boolean(viewerId && message.authorId === viewerId);
  const isAnonymizedStaff = !isStaff && !isOwn && message.authorType === MessageAuthorType.STAFF;

  return {
    id: message.id,
    conversationId: message.conversationId,
    authorId: isAnonymizedStaff ? null : message.authorId,
    authorType: message.authorType,
    authorName: isAnonymizedStaff
      ? "Staff"
      : message.author
        ? (message.author.minecraftUsername ?? message.author.discordDisplayName)
        : null,
    authorMinecraftUsername: isAnonymizedStaff ? null : (message.author?.minecraftUsername ?? null),
    authorAvatarUrl: isAnonymizedStaff
      ? "/HYORI-LOGO-COMPRESSED.jpg"
      : (message.author?.discordAvatarUrl ?? null),
    body: message.body,
    imageUrl: message.imageUrl,
    linkHref: message.linkHref,
    linkLabel: message.linkLabel,
    createdAt: message.createdAt.toISOString(),
    updatedAt: message.updatedAt ? message.updatedAt.toISOString() : undefined,
    deletedAt: isStaff && message.deletedAt ? message.deletedAt.toISOString() : null,
    isEdited,
    versions:
      isStaff && message.versions && message.versions.length > 0
        ? message.versions.map((v) => ({
            id: v.id,
            body: v.body,
            createdAt: v.createdAt.toISOString(),
          }))
        : undefined,
  };
}

export function serializeServiceRequestMessage(
  message: Parameters<typeof serializeConversationMessage>[0],
  type: ServiceType,
  isStaff: boolean,
  viewerId?: string
): SerializedConversationMessage {
  const serialized = serializeConversationMessage(message, isStaff, viewerId);
  if (
    serialized.authorType !== MessageAuthorType.SYSTEM ||
    !serialized.body?.startsWith("Demande créée par ")
  ) {
    return serialized;
  }

  const category = ` (${serviceTypeLabels[type]}).`;
  const oldSuffix = serialized.body.startsWith("Demande créée par l’équipe staff pour ")
    ? category
    : `${category} Le staff te répond ici.`;
  if (serialized.body.endsWith(oldSuffix)) {
    serialized.body = `${serialized.body.slice(0, -oldSuffix.length)}.`;
  }
  return serialized;
}
