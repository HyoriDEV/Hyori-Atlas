import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { requireActivePlayer } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { serializeServiceRequestMessage } from "@/lib/conversation";
import { sendServiceRequestMessage } from "@/lib/actions/service-request-actions";
import { getEnabledPlayerServiceTypes } from "@/lib/service-request-access";
import { isServiceRequestClosed } from "@/lib/service-requests";
import { TicketBackLink } from "@/components/player/ticket-back-link";
import { ConversationChat } from "@/components/conversations/conversation-chat";
import { ServiceRequestDetails } from "@/components/services/service-request-details";
import { ServiceRequestDetailView } from "@/components/services/service-request-detail-view";
import { CancelServiceRequestButton } from "@/components/player/services/cancel-service-request-button";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ requestId: string }>;
}): Promise<Metadata> {
  const { requestId } = await params;
  const user = await requireActivePlayer();
  const request = await prisma.serviceRequest.findFirst({
    where: { id: requestId, playerId: user.id, type: { in: await getEnabledPlayerServiceTypes() } },
    select: { title: true },
  });

  if (!request?.title) {
    return { title: "Demande de service" };
  }

  const cleanTitle = request.title.length > 52 ? `${request.title.slice(0, 49)}...` : request.title;
  return { title: `Service : ${cleanTitle}` };
}

export default async function ServiceRequestDetailPage({
  params,
}: {
  params: Promise<{ requestId: string }>;
}) {
  const { requestId } = await params;
  const user = await requireActivePlayer();

  const request = await prisma.serviceRequest.findUnique({
    where: { id: requestId, type: { in: await getEnabledPlayerServiceTypes() } },
    include: {
      conversation: {
        include: {
          messages: {
            where: { deletedAt: null },
            orderBy: { createdAt: "asc" },
            include: {
              author: true,
              versions: { orderBy: { createdAt: "asc" } },
            },
          },
          members: { where: { userId: user.id } },
        },
      },
    },
  });

  if (!request || request.conversation.members.length === 0) {
    notFound();
  }

  // La demande ouverte est marquée lue pour le joueur.
  await prisma.conversationMember.updateMany({
    where: { conversationId: request.conversationId, userId: user.id },
    data: { lastReadAt: new Date() },
  });

  const isClosed = isServiceRequestClosed(request.status);

  return (
    <ServiceRequestDetailView
      title={request.title}
      type={request.type}
      status={request.status}
      backLink={<TicketBackLink href="/player/services" />}
      actions={!isClosed && <CancelServiceRequestButton requestId={request.id} />}
      details={
        <ServiceRequestDetails
          type={request.type}
          details={request.details}
          createdAt={request.createdAt}
          closedAt={request.closedAt}
        />
      }
    >
      <ConversationChat
        conversationId={request.conversationId}
        initialMessages={request.conversation.messages.map((m) =>
          serializeServiceRequestMessage(m, request.type, false, user.id)
        )}
        viewerId={user.id}
        viewerIsStaff={false}
        sendAction={async (cId, body, imageUrl) => {
          "use server";
          return await sendServiceRequestMessage(request.id, body, imageUrl);
        }}
        disabled={isClosed}
        disabledMessage="Cette demande est close. Les réponses sont fermées."
        className="min-h-0 flex-1"
      />
    </ServiceRequestDetailView>
  );
}
