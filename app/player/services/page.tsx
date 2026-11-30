import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { requireActivePlayer } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { getServerPagePrefs, checkRedirectWithSavedPrefs } from "@/lib/table-preferences";
import { CharacterStatus } from "@/lib/generated/prisma/enums";
import type { ServiceRequestStatus, ServiceType } from "@/lib/generated/prisma/enums";
import { getEnabledPlayerServiceTypes, hasPlayerServiceAccess } from "@/lib/service-request-access";
import {
  closedServiceStatuses,
  openServiceStatuses,
  serviceDefinitions,
  serviceStatusBadgeVariant,
  serviceStatusLabels,
  serviceTypeLabels,
} from "@/lib/service-requests";
import { formatDate } from "@/lib/date";
import { truncate } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { TabsContent } from "@/components/ui/tabs";
import { StatusTabs } from "@/components/dashboard/status-tabs";
import { UnreadDot } from "@/components/ui/unread-dot";
import { LockedFeatureCard } from "@/components/locked-feature-card";
import { NewServiceRequestDialog } from "@/components/player/services/new-service-request-dialog";

export const metadata: Metadata = {
  title: "Services",
};

type ServiceRequestListItem = {
  id: string;
  type: ServiceType;
  title: string;
  status: ServiceRequestStatus;
  createdAt: Date;
  isUnread: boolean;
};

function ServiceRequestList({
  requests,
  emptyTitle,
  emptyDescription,
}: {
  requests: ServiceRequestListItem[];
  emptyTitle: string;
  emptyDescription?: string;
}) {
  if (requests.length === 0) {
    return (
      <Card className="border-dashed">
        <CardContent className="flex flex-col items-center gap-1 py-16 text-center">
          <p className="text-base font-medium">{emptyTitle}</p>
          {emptyDescription && (
            <p className="text-muted-foreground max-w-sm text-sm">{emptyDescription}</p>
          )}
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {requests.map((request) => (
        <Link key={request.id} href={`/player/services/${request.id}`} className="group relative">
          <Card
            size="sm"
            className="hover:border-ring/40 relative overflow-visible transition-colors"
          >
            {request.isUnread && <UnreadDot placement="card" title="Nouveau message non lu" />}
            <CardContent className="flex items-center justify-between gap-4">
              <div className="flex min-w-0 flex-col gap-1">
                <div className="text-muted-foreground flex flex-wrap items-center gap-1.5 text-xs">
                  <Badge variant="outline" className="px-1.5 py-0 text-[10px] font-normal">
                    {serviceTypeLabels[request.type]}
                  </Badge>
                  <span>·</span>
                  <span>
                    {formatDate(request.createdAt, { style: "prefix-long", withTime: true })}
                  </span>
                </div>
                <span className="text-sm font-medium" title={request.title}>
                  {truncate(request.title, 52)}
                </span>
              </div>
              <Badge variant={serviceStatusBadgeVariant(request.status)} className="shrink-0">
                {serviceStatusLabels[request.status]}
              </Badge>
            </CardContent>
          </Card>
        </Link>
      ))}
    </div>
  );
}

export default async function ServicesPage(props: { searchParams: Promise<{ tab?: string }> }) {
  const user = await requireActivePlayer();

  const enabledTypes = await getEnabledPlayerServiceTypes();
  if (!enabledTypes.length) redirect("/player");

  if (!hasPlayerServiceAccess(user.registrationStatus)) {
    return (
      <div className="flex flex-col gap-6">
        <h1 className="font-heading text-2xl font-semibold">Services</h1>
        <LockedFeatureCard description="Les services sont réservés aux joueurs whitelistés." />
      </div>
    );
  }

  const searchParams = await props.searchParams;
  const cookieStore = await cookies();
  const savedPrefs = getServerPagePrefs(cookieStore, "/player/services");
  const redirectUrl = checkRedirectWithSavedPrefs("/player/services", searchParams, savedPrefs);
  if (redirectUrl) {
    redirect(redirectUrl);
  }

  const activeTab = searchParams.tab === "archived" ? "archived" : "active";

  const findRequests = (statuses: ServiceRequestStatus[]) =>
    prisma.serviceRequest.findMany({
      where: { playerId: user.id, type: { in: enabledTypes }, status: { in: statuses } },
      select: {
        id: true,
        type: true,
        title: true,
        status: true,
        createdAt: true,
        conversation: {
          select: {
            members: {
              where: { userId: user.id },
              select: { lastReadAt: true, joinedAt: true },
            },
            messages: {
              where: { deletedAt: null, authorId: { not: user.id } },
              orderBy: { createdAt: "desc" },
              take: 1,
              select: { createdAt: true },
            },
          },
        },
      },
      orderBy: { lastMessageAt: "desc" },
    });

  const [openRequests, closedRequests, activeCharacter] = await Promise.all([
    findRequests(openServiceStatuses),
    findRequests(closedServiceStatuses),
    prisma.characterSheet.findFirst({
      where: { playerId: user.id, status: CharacterStatus.ACTIVE },
      orderBy: { createdAt: "desc" },
      select: { name: true },
    }),
  ]);

  const formatRequests = (list: typeof openRequests): ServiceRequestListItem[] =>
    list.map((request) => {
      const member = request.conversation.members[0];
      const lastOtherMessage = request.conversation.messages[0];
      const threshold = member?.lastReadAt ?? member?.joinedAt ?? new Date(0);
      return {
        id: request.id,
        type: request.type,
        title: request.title,
        status: request.status,
        createdAt: request.createdAt,
        isUnread: Boolean(lastOtherMessage && lastOtherMessage.createdAt > threshold),
      };
    });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="font-heading text-2xl font-semibold">Services</h1>
          <p className="text-muted-foreground text-sm">
            {serviceDefinitions
              .filter(({ type }) => enabledTypes.includes(type))
              .map(({ label }) => label)
              .join(" · ")}
          </p>
        </div>
        <NewServiceRequestDialog
          enabledTypes={enabledTypes}
          characterName={activeCharacter?.name ?? null}
        />
      </div>

      <StatusTabs
        activeTab={activeTab}
        activeCount={openRequests.length}
        archivedCount={closedRequests.length}
        activeLabel="En cours"
        archivedLabel="Closes"
      >
        <TabsContent value="active">
          <ServiceRequestList
            requests={formatRequests(openRequests)}
            emptyTitle="Aucune demande en cours."
            emptyDescription="Utilise le bouton Nouvelle demande pour choisir un service."
          />
        </TabsContent>
        <TabsContent value="archived">
          <ServiceRequestList
            requests={formatRequests(closedRequests)}
            emptyTitle="Aucune demande close."
            emptyDescription="Les demandes terminées, refusées ou annulées apparaîtront ici."
          />
        </TabsContent>
      </StatusTabs>
    </div>
  );
}
