import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { requireRole } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { Role, ServiceType } from "@/lib/generated/prisma/enums";
import { serviceStaffRoles } from "@/lib/navigation";
import { formatDate } from "@/lib/date";
import { serializeConversationMessage } from "@/lib/conversation";
import { sendStaffServiceRequestMessage } from "@/lib/actions/service-request-actions";
import {
  isServiceRequestClosed,
  readServiceDetails,
  serviceTypeLabels,
} from "@/lib/service-requests";
import { Badge } from "@/components/ui/badge";
import { AtlasBackButton } from "@/components/dashboard/atlas-back-button";
import { ConversationChat } from "@/components/conversations/conversation-chat";
import { ServiceRequestDetails } from "@/components/services/service-request-details";
import { ServiceRequestDetailsSheet } from "@/components/services/service-request-details-sheet";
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

  const details = (
    <ServiceRequestDetails
      type={request.type}
      status={request.status}
      details={request.details}
      createdAt={request.createdAt}
      closedAt={request.closedAt}
      viewer="staff"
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
  );

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col gap-3 sm:gap-4">
      <div className="flex shrink-0 flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <AtlasBackButton href="/staff/services" className="mt-0.5 shrink-0" />
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <h1 className="font-heading text-base leading-snug font-semibold break-words sm:text-lg">
              {request.title}
            </h1>
            <div className="text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
              <PlayerPreviewLink
                href={`/staff/atlas/${request.playerId}`}
                preview={getStaffPlayerPreview(request.player)}
                className="hover:text-foreground font-medium"
              >
                {playerName}
              </PlayerPreviewLink>
              <span className="text-muted-foreground/50">·</span>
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
          <ServiceStatusActions
            requestId={request.id}
            status={request.status}
            isAdmin={staffUser.role === Role.ADMIN}
          />
        </div>
      </div>

      <div className="grid min-h-0 flex-1 gap-6 lg:grid-cols-7">
        <div className="flex min-h-0 flex-1 flex-col lg:col-span-5">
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
        </div>
        <div className="hidden min-h-0 overflow-y-auto lg:col-span-2 lg:flex lg:flex-col">
          {details}
        </div>
      </div>
    </div>
  );
}
