import { getCurrentUser } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import {
  getConversationTypingNames,
  setConversationTyping,
  subscribe,
} from "@/lib/services/conversation-events";
import {
  ConversationType,
  MessageAuthorType,
  RegistrationStatus,
  TicketStatus,
} from "@/lib/generated/prisma/enums";
import type {
  ConversationEventPayload,
  SerializedConversationMessage,
} from "@/lib/services/conversation-events";
import { canAccessConversationAsStaff } from "@/lib/ticket-access";
import { isServiceEnabledForPlayers } from "@/lib/service-request-access";
import { isServiceRequestClosed } from "@/lib/service-requests";
import { getGlobalSettings } from "@/lib/services/settings-service";

export const dynamic = "force-dynamic";

async function getStreamAccess(request: Request, conversationId: string) {
  const user = await getCurrentUser();

  if (!user) {
    return new Response(null, { status: 401 });
  }

  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    select: {
      type: true,
      ticket: { select: { status: true } },
      serviceRequest: { select: { type: true, status: true } },
      members: {
        where: { userId: user.id },
        select: { userId: true },
      },
    },
  });

  if (!conversation) {
    return new Response(null, { status: 404 });
  }
  const isMember = conversation.members.length > 0;

  const isService = conversation.type === ConversationType.SERVICE;
  const staffView = new URL(request.url).searchParams.get("asStaff") === "1";
  const hasStaffAccess =
    (!isService || staffView) && (await canAccessConversationAsStaff(user, conversationId));

  if (!isMember && !hasStaffAccess) {
    return new Response(null, { status: 403 });
  }

  const isPlayerServiceStream = isService && !hasStaffAccess;
  const playerServiceType = isPlayerServiceStream ? conversation.serviceRequest?.type : undefined;

  if (
    isPlayerServiceStream &&
    (!playerServiceType || !(await isServiceEnabledForPlayers(playerServiceType)))
  ) {
    return new Response(null, { status: 404 });
  }

  return { user, conversation, isMember, hasStaffAccess, staffView, playerServiceType };
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ conversationId: string }> }
) {
  // A cross-origin form cannot set this header. No draft text is transferred.
  const signal = /^(active|idle):([0-9a-f]{32})$/.exec(request.headers.get("X-Atlas-Typing") ?? "");
  if (!signal) return new Response(null, { status: 400 });

  const { conversationId } = await params;
  const access = await getStreamAccess(request, conversationId);
  if (access instanceof Response) return access;
  const { user, conversation, isMember, hasStaffAccess, staffView } = access;
  const active = signal[1] === "active";
  const asStaff = staffView && hasStaffAccess;

  if ((staffView && !asStaff) || (!asStaff && !isMember)) {
    return new Response(null, { status: 403 });
  }
  if (
    active &&
    (conversation.ticket?.status === TicketStatus.ARCHIVED ||
      (conversation.serviceRequest && isServiceRequestClosed(conversation.serviceRequest.status)) ||
      (!asStaff &&
        (user.registrationStatus === RegistrationStatus.REJECTED ||
          (conversation.type === ConversationType.RP_TRACKING &&
            !(await getGlobalSettings()).rpTrackingAccessEnabled))))
  ) {
    return new Response(null, { status: 403 });
  }

  setConversationTyping(
    conversationId,
    {
      userId: user.id,
      name: user.minecraftUsername ?? user.discordDisplayName,
      authorType: asStaff ? MessageAuthorType.STAFF : MessageAuthorType.PLAYER,
    },
    signal[2],
    active
  );
  return new Response(null, { status: 204 });
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ conversationId: string }> }
) {
  const { conversationId } = await params;
  const access = await getStreamAccess(request, conversationId);
  if (access instanceof Response) return access;
  const { user, hasStaffAccess, staffView, playerServiceType } = access;

  const encoder = new TextEncoder();
  let unsubscribe: (() => void) | null = null;
  let keepAliveInterval: ReturnType<typeof setInterval> | null = null;

  function anonymizeStaffMessage(
    msg: SerializedConversationMessage
  ): SerializedConversationMessage {
    if (msg.authorType !== MessageAuthorType.STAFF || (user && msg.authorId === user.id))
      return msg;
    return {
      ...msg,
      authorId: null,
      authorName: "Staff",
      authorMinecraftUsername: null,
      authorAvatarUrl: "/HYORI-LOGO-COMPRESSED.jpg",
      versions: undefined,
      deletedAt: null,
    };
  }

  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode(": connected\n\n"));
      let previousTyping: string | undefined;

      function sendEvent(event: ConversationEventPayload) {
        try {
          if ("type" in event && event.type === "TYPING") {
            const names = getConversationTypingNames(
              conversationId,
              user.id,
              hasStaffAccess && staffView
            );
            const data = JSON.stringify(names);
            if (data !== previousTyping) {
              controller.enqueue(encoder.encode(`event: typing\ndata: ${data}\n\n`));
              previousTyping = data;
            }
            return;
          }

          let payload = event;
          if (!hasStaffAccess) {
            if ("type" in payload) {
              if (payload.type === "CREATE") {
                payload = { ...payload, message: anonymizeStaffMessage(payload.message) };
              } else if (payload.type === "UPDATE") {
                payload = { ...payload, message: anonymizeStaffMessage(payload.message) };
              }
            } else if ("authorType" in payload) {
              payload = anonymizeStaffMessage(payload);
            }
          }
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
        } catch {
          // Stream controller might already be closed
        }
      }

      let pendingEvents = Promise.resolve();
      function dispatchEvent(event: ConversationEventPayload) {
        if (!playerServiceType) {
          sendEvent(event);
          return;
        }

        // Une connexion joueur déjà ouverte doit respecter la configuration à chaque événement.
        pendingEvents = pendingEvents
          .then(async () => {
            if (await isServiceEnabledForPlayers(playerServiceType)) sendEvent(event);
          })
          .catch((error) =>
            console.warn("[ServiceStream] Vérification de l'accès impossible", error)
          );
      }
      unsubscribe = subscribe(conversationId, dispatchEvent);
      sendEvent({ type: "TYPING" });

      // Keep connection alive through reverse proxies (e.g. Nginx default 60s timeout)
      keepAliveInterval = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(": keepalive\n\n"));
        } catch {
          if (keepAliveInterval) {
            clearInterval(keepAliveInterval);
            keepAliveInterval = null;
          }
        }
      }, 25000);
    },
    cancel() {
      if (keepAliveInterval) {
        clearInterval(keepAliveInterval);
        keepAliveInterval = null;
      }
      unsubscribe?.();
    },
  });

  request.signal.addEventListener("abort", () => {
    if (keepAliveInterval) {
      clearInterval(keepAliveInterval);
      keepAliveInterval = null;
    }
    unsubscribe?.();
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
