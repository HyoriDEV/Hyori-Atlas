import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { requireRole } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { Role, ServiceType } from "@/lib/generated/prisma/enums";
import { serviceStaffRoles } from "@/lib/navigation";
import { serializeConversationMessage } from "@/lib/conversation";
import { sendStaffServiceRequestMessage } from "@/lib/actions/service-request-actions";
import { isServiceRequestClosed, readServiceDetails } from "@/lib/service-requests";
import { AtlasBackButton } from "@/components/dashboard/atlas-back-button";
import { ConversationChat } from "@/components/conversations/conversation-chat";
import { ServiceRequestDetails } from "@/components/services/service-request-details";
import { ServiceRequestDetailView } from "@/components/services/service-request-detail-view";
import { ServiceStatusActions } from "@/components/staff/services/service-status-actions";
import { MaterialCounterEditor } from "@/components/staff/services/material-counter-editor";
import { PlayerPreviewLink } from "@/components/staff/player-preview-link";
import { getStaffPlayerPreview, staffPlayerPreviewSheets } from "@/lib/staff-player-preview";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ requestId: string }>;
}): Promise<Metadata> {
  const { requestId } = await params;
  await requireRole(serviceStaffRoles);
  const request = await prisma.serviceRequest.findUnique({
    where: { id: requestId },
    select: { title: true },
  });

  if (!request?.title) {
    return { title: "Demande de service" };
  }

  const cleanTitle = request.title.length > 52 ? `${request.title.slice(0, 49)}...` : request.title;
  return { title: `Service : ${cleanTitle}` };
}

export default async function ServiceRequestStaffDetailPage({
  params,
}: {
  params: Promise<{ requestId: string }>;
}) {
  const { requestId } = await params;
  const staffUser = await requireRole(serviceStaffRoles);

  const request = await prisma.serviceRequest.findUnique({
    where: { id: requestId },
    include: {
      player: {
        select: {
          minecraftUsername: true,
          discordDisplayName: true,
          registrationStatus: true,
          characterSheets: staffPlayerPreviewSheets,
        },
      },
      handledBy: {
        select: { minecraftUsername: true, discordDisplayName: true },
      },
      conversation: {
        include: {
          messages: {
            orderBy: { createdAt: "asc" },
            include: {
              author: true,
              versions: { orderBy: { createdAt: "asc" } },
            },
          },
          reads: { where: { userId: staffUser.id } },
        },
      },
    },
  });

  if (!request) {
    notFound();
  }

  // La lecture précédente sert au séparateur « Nouveaux messages », puis la demande est marquée lue.
  const previousReadAt = request.conversation.reads[0]?.lastReadAt ?? null;
  const readAt = new Date();
  await prisma.conversationRead.upsert({
    where: {
      conversationId_userId: { conversationId: request.conversationId, userId: staffUser.id },
    },
    create: { conversationId: request.conversationId, userId: staffUser.id, lastReadAt: readAt },
    update: { lastReadAt: readAt },
  });

  const playerName = request.player.minecraftUsername ?? request.player.discordDisplayName;
  const handledByName = request.handledBy
    ? (request.handledBy.minecraftUsername ?? request.handledBy.discordDisplayName)
    : null;
  const isClosed = isServiceRequestClosed(request.status);
  const assignedCounter = readServiceDetails(request.details).assignedCounter ?? null;

  return (
    <ServiceRequestDetailView
      title={request.title}
      type={request.type}
      status={request.status}
      backLink={<AtlasBackButton href="/staff/services" />}
      actions={
        <ServiceStatusActions
          requestId={request.id}
          status={request.status}
          isAdmin={staffUser.role === Role.ADMIN}
        />
      }
      details={
        <ServiceRequestDetails
          type={request.type}
          details={request.details}
          createdAt={request.createdAt}
          closedAt={request.closedAt}
          viewer="staff"
          player={
            <PlayerPreviewLink
              href={`/staff/atlas/${request.playerId}`}
              preview={getStaffPlayerPreview(request.player)}
              className="hover:underline"
            >
              {playerName}
            </PlayerPreviewLink>
          }
          handledByName={handledByName}
          counterEditor={
            request.type === ServiceType.MATERIAL_ORDER && !isClosed ? (
              <MaterialCounterEditor
                key={assignedCounter}
                requestId={request.id}
                assignedCounter={assignedCounter}
              />
            ) : undefined
          }
        />
      }
    >
      <ConversationChat
        conversationId={request.conversationId}
        initialMessages={request.conversation.messages.map((m) =>
          serializeConversationMessage(m, true)
        )}
        viewerId={staffUser.id}
        viewerIsStaff
        unreadSince={previousReadAt?.toISOString() ?? null}
        sendAction={async (cId, body, imageUrl) => {
          "use server";
          return await sendStaffServiceRequestMessage(request.id, body, imageUrl);
        }}
        disabled={isClosed}
        disabledMessage="Cette demande est close. Repasse-la « En cours » pour répondre."
        className="min-h-0 flex-1"
      />
    </ServiceRequestDetailView>
  );
}
