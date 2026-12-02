import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { requireRole } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { Role, ServiceType } from "@/lib/generated/prisma/enums";
import { serviceStaffRoles } from "@/lib/navigation";
import { serializeServiceRequestMessage } from "@/lib/conversation";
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
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { SkinHead } from "@/components/ui/skin-head";

function RequestPerson({
  minecraftUsername,
  discordDisplayName,
  discordAvatarUrl,
}: {
  minecraftUsername: string | null;
  discordDisplayName: string;
  discordAvatarUrl: string | null;
}) {
  const name = minecraftUsername || discordDisplayName;

  return (
    <span className="flex max-w-full items-start gap-1.5">
      <span className="min-w-0 wrap-anywhere">{name}</span>
      {minecraftUsername ? (
        <SkinHead
          aria-hidden="true"
          size="sm"
          username={minecraftUsername}
          className="data-[size=sm]:size-4"
        />
      ) : (
        <Avatar aria-hidden="true" size="sm" className="data-[size=sm]:size-4">
          <AvatarImage src={discordAvatarUrl ?? undefined} alt="" />
          <AvatarFallback>{name.charAt(0).toUpperCase()}</AvatarFallback>
        </Avatar>
      )}
    </span>
  );
}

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
          discordAvatarUrl: true,
          registrationStatus: true,
          characterSheets: staffPlayerPreviewSheets,
        },
      },
      handledBy: {
        select: { minecraftUsername: true, discordDisplayName: true, discordAvatarUrl: true },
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
              className="block max-w-full hover:underline"
            >
              <RequestPerson {...request.player} />
            </PlayerPreviewLink>
          }
          handledBy={request.handledBy ? <RequestPerson {...request.handledBy} /> : null}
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
          serializeServiceRequestMessage(m, request.type, true)
        )}
        viewerId={staffUser.id}
        viewerIsStaff
        showPlayerPreviews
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
