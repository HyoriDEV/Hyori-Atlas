import { MessageAuthorType, type TicketStatus } from "@/lib/generated/prisma/enums";

type TypingParticipant = {
  userId: string;
  name: string;
  authorType: typeof MessageAuthorType.PLAYER | typeof MessageAuthorType.STAFF;
};

type TypingPresence = {
  participant: TypingParticipant;
  sessionId: string;
  expiration: ReturnType<typeof setTimeout>;
};

const TYPING_TIMEOUT_MS = 7000;

export interface SerializedConversationMessageVersion {
  id: string;
  body: string | null;
  createdAt: string;
}

export interface SerializedConversationMessage {
  id: string;
  conversationId: string;
  authorId: string | null;
  authorType: MessageAuthorType;
  authorName: string | null;
  authorMinecraftUsername: string | null;
  authorAvatarUrl: string | null;
  body: string | null;
  imageUrl: string | null;
  linkHref: string | null;
  linkLabel: string | null;
  createdAt: string;
  updatedAt?: string;
  deletedAt?: string | null;
  isEdited?: boolean;
  versions?: SerializedConversationMessageVersion[];
}

export type ConversationEventPayload =
  | { type: "CREATE"; message: SerializedConversationMessage }
  | { type: "UPDATE"; message: SerializedConversationMessage }
  | { type: "DELETE"; messageId: string; conversationId: string; deletedAt?: string }
  | { type: "STATUS_CHANGE"; status: TicketStatus; conversationId?: string }
  | { type: "TYPING" }
  | SerializedConversationMessage;

type Subscriber = (event: ConversationEventPayload) => void;

const globalForConversation = globalThis as unknown as {
  conversationSubscribers?: Map<string, Set<Subscriber>>;
  conversationTyping?: Map<string, Map<string, TypingPresence>>;
};

if (!globalForConversation.conversationSubscribers) {
  globalForConversation.conversationSubscribers = new Map<string, Set<Subscriber>>();
}

const subscribersByConversationId = globalForConversation.conversationSubscribers;
const typingByConversationId = (globalForConversation.conversationTyping ??= new Map<
  string,
  Map<string, TypingPresence>
>());

export function getConversationTypingNames(
  conversationId: string,
  viewerId: string,
  viewerIsStaff: boolean
): string[] {
  const participants = typingByConversationId.get(conversationId);
  if (!participants) return [];

  return Array.from(participants.values())
    .map(({ participant }) => participant)
    .filter(({ userId }) => userId !== viewerId)
    .map(({ authorType, name }) =>
      authorType === MessageAuthorType.STAFF && !viewerIsStaff ? "Le staff" : name
    );
}

export function setConversationTyping(
  conversationId: string,
  participant: TypingParticipant,
  sessionId: string,
  active: boolean
): void {
  const participants =
    typingByConversationId.get(conversationId) ?? new Map<string, TypingPresence>();
  const previous = participants.get(participant.userId);

  function stop() {
    const presence = participants.get(participant.userId);
    if (!presence || presence.sessionId !== sessionId) return;
    clearTimeout(presence.expiration);
    participants.delete(participant.userId);
    if (participants.size === 0) typingByConversationId.delete(conversationId);
    publish(conversationId, { type: "TYPING" });
  }

  if (!active) {
    stop();
    return;
  }

  clearTimeout(previous?.expiration);
  const expiration = setTimeout(stop, TYPING_TIMEOUT_MS);
  participants.set(participant.userId, { participant, sessionId, expiration });
  typingByConversationId.set(conversationId, participants);
  if (
    !previous ||
    previous.participant.name !== participant.name ||
    previous.participant.authorType !== participant.authorType
  ) {
    publish(conversationId, { type: "TYPING" });
  }
}

export function subscribe(conversationId: string, fn: Subscriber): () => void {
  const existing = subscribersByConversationId.get(conversationId);
  const subscribers = existing ?? new Set<Subscriber>();
  if (!existing) {
    subscribersByConversationId.set(conversationId, subscribers);
  }
  subscribers.add(fn);

  return () => {
    subscribers.delete(fn);
    if (subscribers.size === 0) {
      subscribersByConversationId.delete(conversationId);
    }
  };
}

export function publish(conversationId: string, event: ConversationEventPayload): void {
  const subscribers = subscribersByConversationId.get(conversationId);
  if (!subscribers || subscribers.size === 0) return;
  for (const fn of subscribers) {
    try {
      fn(event);
    } catch (err) {
      console.error("[conversation-events] Error dispatching event to subscriber:", err);
    }
  }
}
