import { getCurrentUser } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { subscribe } from "@/lib/services/conversation-events";
import { ConversationType, MessageAuthorType } from "@/lib/generated/prisma/enums";
import type {
  ConversationEventPayload,
  SerializedConversationMessage,
} from "@/lib/services/conversation-events";
import { canAccessConversationAsStaff } from "@/lib/ticket-access";
import { isServiceEnabledForPlayers } from "@/lib/service-request-access";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ conversationId: string }> }
) {
  const { conversationId } = await params;
  const user = await getCurrentUser();

  if (!user) {
    return new Response(null, { status: 401 });
  }

  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    include: {
      serviceRequest: { select: { type: true } },
      members: {
        where: { userId: user.id },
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

  const encoder = new TextEncoder();
  let unsubscribe: (() => void) | null = null;
  let keepAliveInterval: ReturnType<typeof setInterval> | null = null;

  function anonymizeStaffMessage(
    msg: SerializedConversationMessage
  ): SerializedConversationMessage {
    if (msg.authorType !== MessageAuthorType.STAFF || (user && msg.authorId === user.id)) return msg;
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

      function sendEvent(event: ConversationEventPayload) {
        try {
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
      unsubscribe = subscribe(conversationId, (event) => {
        if (!playerServiceType) {
          sendEvent(event);
          return;
        }

        // Une connexion joueur déjà ouverte doit respecter la configuration à chaque événement.
        pendingEvents = pendingEvents
          .then(async () => {
            if (await isServiceEnabledForPlayers(playerServiceType)) sendEvent(event);
          })
          .catch((error) => console.warn("[ServiceStream] Vérification de l'accès impossible", error));
      });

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
