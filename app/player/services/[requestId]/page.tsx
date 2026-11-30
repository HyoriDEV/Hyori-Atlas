import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { requireActivePlayer } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { formatDate } from "@/lib/date";
import { serializeConversationMessage } from "@/lib/conversation";
import { sendServiceRequestMessage } from "@/lib/actions/service-request-actions";
import { getEnabledPlayerServiceTypes } from "@/lib/service-request-access";
import { isServiceRequestClosed, serviceTypeLabels } from "@/lib/service-requests";
import { Badge } from "@/components/ui/badge";
import { TicketBackLink } from "@/components/player/ticket-back-link";
import { ConversationChat } from "@/components/conversations/conversation-chat";
import { ServiceRequestDetails } from "@/components/services/service-request-details";
import { ServiceRequestDetailsSheet } from "@/components/services/service-request-details-sheet";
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

  const details = (
    <ServiceRequestDetails
      type={request.type}
      status={request.status}
      details={request.details}
      createdAt={request.createdAt}
      closedAt={request.closedAt}
    />
  );

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col gap-3 sm:gap-4">
      <div className="flex shrink-0 flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <TicketBackLink href="/player/services" className="mt-0.5 shrink-0" />
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <h1 className="font-heading text-base leading-snug font-semibold break-words sm:text-lg">
              {request.title}
            </h1>
            <div className="text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
              <Badge variant="outline" className="px-1.5 py-0 text-[10px] font-normal">
                {serviceTypeLabels[request.type]}
              </Badge>
              <span className="text-muted-foreground/50">·</span>
              <span className="whitespace-nowrap">
                {formatDate(request.createdAt, { style: "prefix-long", withTime: true })}
              </span>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2 pl-11 sm:pl-0">
          <ServiceRequestDetailsSheet className="lg:hidden">{details}</ServiceRequestDetailsSheet>
          {!isClosed && <CancelServiceRequestButton requestId={request.id} />}
        </div>
      </div>

      <div className="grid min-h-0 flex-1 gap-6 lg:grid-cols-7">
        <div className="flex min-h-0 flex-1 flex-col lg:col-span-5">
          <ConversationChat
            conversationId={request.conversationId}
            initialMessages={request.conversation.messages.map((m) =>
              serializeConversationMessage(m, false, user.id)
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
        </div>
        <div className="hidden min-h-0 overflow-y-auto lg:col-span-2 lg:flex lg:flex-col">
          {details}
        </div>
      </div>
    </div>
  );
}
