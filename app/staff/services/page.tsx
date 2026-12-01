import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { requireRole } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import {
  getServerPagePrefs,
  checkRedirectWithSavedPrefs,
  resolvePageSize,
  DEFAULT_PAGE_SIZE_OPTIONS,
} from "@/lib/table-preferences";
import { serviceStaffRoles } from "@/lib/navigation";
import {
  getEnabledPlayerServiceTypes,
  getUnreadServiceRequests,
  serviceRequestSearchWhere,
} from "@/lib/service-request-access";
import {
  closedServiceStatuses,
  openServiceStatuses,
  serviceStatusBadgeVariant,
  serviceStatusLabels,
  serviceTypeShortLabels,
} from "@/lib/service-requests";
import { formatDate } from "@/lib/date";
import { cn, truncate } from "@/lib/utils";
import {
  CharacterStatus,
  MessageAuthorType,
  RegistrationStatus,
  ServiceType,
} from "@/lib/generated/prisma/enums";
import type { Prisma } from "@/lib/generated/prisma/client";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { SkinHead } from "@/components/ui/skin-head";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TablePagination } from "@/components/dashboard/table-pagination";
import { ViewTabs } from "@/components/dashboard/view-tabs";
import { TableSearchFilters } from "@/components/dashboard/ticket-filters";
import { NewServiceRequestDialog } from "@/components/services/new-service-request-dialog";
import { TicketTableRow } from "@/components/dashboard/ticket-table-row";
import { UnreadDot } from "@/components/ui/unread-dot";
import { PlayerPreviewLink } from "@/components/staff/player-preview-link";
import { getStaffPlayerPreview, staffPlayerPreviewSheets } from "@/lib/staff-player-preview";

export const metadata: Metadata = {
  title: "Services",
};

const DEFAULT_PAGE_SIZE = 10;
const LAST_MESSAGE_PREVIEW_LENGTH = 90;

const SERVICE_VIEWS = ["open", "closed"] as const;
type ServiceView = (typeof SERVICE_VIEWS)[number];
const DEFAULT_SERVICE_VIEW: ServiceView = "open";

const SERVICE_TYPE_TABS = [
  { value: ServiceType.CUSTOM_TRAME, label: "Trames" },
  { value: ServiceType.MATERIAL_ORDER, label: "Matériaux" },
  { value: ServiceType.BUILD_PRINT, label: "Prints" },
  { value: ServiceType.CUSTOM_ITEM, label: "Items" },
  { value: ServiceType.DEV_SUGGESTION, label: "Suggestions" },
];
const SERVICE_TYPE_FILTERS = ["all", ...SERVICE_TYPE_TABS.map(({ value }) => value)] as const;
type ServiceTypeFilter = "all" | ServiceType;

function isServiceView(value: unknown): value is ServiceView {
  return typeof value === "string" && (SERVICE_VIEWS as readonly string[]).includes(value);
}

function isServiceTypeFilter(value: unknown): value is ServiceTypeFilter {
  return typeof value === "string" && (SERVICE_TYPE_FILTERS as readonly string[]).includes(value);
}

type PageProps = {
  searchParams: Promise<{
    q?: string;
    tab?: string;
    type?: string;
    page?: string;
    pageSize?: string;
  }>;
};

export default async function ServicesStaffListPage(props: PageProps) {
  const staffUser = await requireRole(serviceStaffRoles);

  const searchParams = await props.searchParams;
  const cookieStore = await cookies();
  const rawSavedPrefs = getServerPagePrefs(cookieStore, "/staff/services");
  const savedPrefs = { ...rawSavedPrefs };
  if (savedPrefs.tab && !isServiceView(savedPrefs.tab)) {
    delete savedPrefs.tab;
  }
  if (savedPrefs.type && !isServiceTypeFilter(savedPrefs.type)) {
    delete savedPrefs.type;
  }
  const redirectUrl = checkRedirectWithSavedPrefs("/staff/services", searchParams, savedPrefs);
  if (redirectUrl) {
    redirect(redirectUrl);
  }

  const query = typeof searchParams.q === "string" ? searchParams.q.trim() : "";
  const page = Math.max(1, parseInt(searchParams.page ?? "1", 10) || 1);
  const pageSize = resolvePageSize(searchParams.pageSize, savedPrefs.pageSize, DEFAULT_PAGE_SIZE);
  const view: ServiceView = isServiceView(searchParams.tab)
    ? searchParams.tab
    : DEFAULT_SERVICE_VIEW;
  const typeFilter: ServiceTypeFilter = isServiceTypeFilter(searchParams.type)
    ? searchParams.type
    : "all";

  const typeWhere: Prisma.ServiceRequestWhereInput =
    typeFilter === "all" ? {} : { type: typeFilter };
  const viewWhere = (target: ServiceView): Prisma.ServiceRequestWhereInput => ({
    status: { in: target === "open" ? openServiceStatuses : closedServiceStatuses },
  });

  const searchWhere = serviceRequestSearchWhere(query);
  const [statusCounts, typeCounts, requests, unreadRequests, enabledTypes, availablePlayers] =
    await Promise.all([
      prisma.serviceRequest.groupBy({
        by: ["status"],
        where: { AND: [searchWhere, typeWhere] },
        _count: { _all: true },
      }),
      prisma.serviceRequest.groupBy({
        by: ["type"],
        where: { AND: [searchWhere, viewWhere(view)] },
        _count: { _all: true },
      }),
      prisma.serviceRequest.findMany({
        where: { AND: [searchWhere, typeWhere, viewWhere(view)] },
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
            select: { minecraftUsername: true, discordDisplayName: true },
          },
          conversation: {
            select: {
              messages: {
                where: { deletedAt: null, authorType: { not: MessageAuthorType.SYSTEM } },
                orderBy: { createdAt: "desc" },
                take: 1,
                select: {
                  body: true,
                  imageUrl: true,
                  authorId: true,
                  author: { select: { minecraftUsername: true, discordDisplayName: true } },
                },
              },
            },
          },
        },
        orderBy:
          view === "open"
            ? [{ status: "asc" }, { lastMessageAt: "desc" }]
            : [{ closedAt: { sort: "desc", nulls: "last" } }, { lastMessageAt: "desc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      getUnreadServiceRequests(staffUser),
      getEnabledPlayerServiceTypes(),
      prisma.user.findMany({
        where: { registrationStatus: RegistrationStatus.WHITELISTED },
        select: {
          id: true,
          minecraftUsername: true,
          discordDisplayName: true,
          discordUsername: true,
          discordAvatarUrl: true,
          role: true,
          characterSheets: {
            where: { status: CharacterStatus.ACTIVE },
            orderBy: { createdAt: "desc" },
            take: 1,
            select: { name: true },
          },
        },
        orderBy: { discordDisplayName: "asc" },
      }),
    ]);

  const unreadIds = new Set(unreadRequests.map(({ id }) => id));
  const countByStatus = new Map(statusCounts.map(({ status, _count }) => [status, _count._all]));
  const openCount = openServiceStatuses.reduce(
    (sum, status) => sum + (countByStatus.get(status) ?? 0),
    0
  );
  const closedCount = closedServiceStatuses.reduce(
    (sum, status) => sum + (countByStatus.get(status) ?? 0),
    0
  );

  const countByType = new Map(typeCounts.map((entry) => [entry.type, entry._count._all]));
  const totalForView = typeCounts.reduce((sum, entry) => sum + entry._count._all, 0);

  const totalCount = view === "open" ? openCount : closedCount;
  const totalPages = Math.ceil(totalCount / pageSize) || 1;
  const columnCount = 5;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-heading text-2xl font-semibold">Services</h1>
        <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto">
          <TableSearchFilters
            query={query}
            filters={[
              {
                param: "tab",
                label: "Statut de la demande",
                value: view,
                defaultValue: DEFAULT_SERVICE_VIEW,
                items: [
                  { value: "open", label: `À traiter (${openCount})` },
                  { value: "closed", label: `Closes (${closedCount})` },
                ],
              },
            ]}
          />
          <NewServiceRequestDialog
            availablePlayers={availablePlayers}
            enabledTypes={enabledTypes}
          />
        </div>
      </div>

      <ViewTabs<ServiceTypeFilter>
        mobileSelect
        paramName="type"
        activeView={typeFilter}
        defaultView="all"
        tabs={[
          { value: "all", label: "Tous", count: totalForView },
          ...SERVICE_TYPE_TABS.map(({ value, label }) => ({
            value,
            label,
            count: countByType.get(value) ?? 0,
          })),
        ]}
      />

      <Card className="gap-0 overflow-hidden py-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-6">Demande</TableHead>
              <TableHead>Joueur</TableHead>
              <TableHead>Statut</TableHead>
              <TableHead className="hidden md:table-cell">Suivie par</TableHead>
              <TableHead className="hidden xl:table-cell">Dernière activité</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {requests.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={columnCount}
                  className="text-muted-foreground py-10 text-center text-sm"
                >
                  {query ? "Aucune demande ne correspond à la recherche." : "Aucune demande."}
                </TableCell>
              </TableRow>
            ) : (
              requests.map((request) => {
                const isUnread = unreadIds.has(request.id);
                const playerName =
                  request.player.minecraftUsername ?? request.player.discordDisplayName;
                const href = `/staff/services/${request.id}`;
                const handledByName = request.handledBy
                  ? (request.handledBy.minecraftUsername ?? request.handledBy.discordDisplayName)
                  : null;
                const lastMessage = request.conversation.messages[0];
                const lastMessageAuthor = lastMessage
                  ? lastMessage.authorId === staffUser.id
                    ? "Moi"
                    : (lastMessage.author?.minecraftUsername ??
                      lastMessage.author?.discordDisplayName ??
                      "Inconnu")
                  : null;
                const lastMessageText = lastMessage
                  ? lastMessage.body
                    ? truncate(lastMessage.body.replace(/\s+/g, " "), LAST_MESSAGE_PREVIEW_LENGTH)
                    : lastMessage.imageUrl
                      ? "Image"
                      : ""
                  : null;

                return (
                  <TicketTableRow key={request.id} href={href}>
                    <TableCell className="relative max-w-md pl-6">
                      {isUnread && <UnreadDot placement="table" title="Non lu" />}
                      <div className="flex max-w-[55vw] min-w-0 flex-col gap-0.5 sm:max-w-md">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span
                            className={cn("truncate", isUnread ? "font-semibold" : "font-medium")}
                            title={request.title}
                          >
                            {request.title}
                          </span>
                          <Badge variant="secondary" className="shrink-0 px-1.5 py-0 text-[10px]">
                            {serviceTypeShortLabels[request.type]}
                          </Badge>
                        </div>
                        {lastMessage && (
                          <span
                            className={cn(
                              "truncate text-xs",
                              isUnread ? "text-foreground/80" : "text-muted-foreground"
                            )}
                          >
                            {lastMessageAuthor} : {lastMessageText}
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="inline-flex items-center gap-2">
                        {request.player.minecraftUsername ? (
                          <SkinHead
                            size="sm"
                            username={request.player.minecraftUsername}
                            className="shrink-0"
                          />
                        ) : (
                          <Avatar size="sm" className="shrink-0">
                            <AvatarImage
                              src={request.player.discordAvatarUrl ?? undefined}
                              alt={playerName}
                            />
                            <AvatarFallback>{playerName.charAt(0).toUpperCase()}</AvatarFallback>
                          </Avatar>
                        )}
                        <PlayerPreviewLink
                          href={href}
                          preview={getStaffPlayerPreview(request.player)}
                          className="font-medium"
                        >
                          {playerName}
                        </PlayerPreviewLink>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={serviceStatusBadgeVariant(request.status)}
                        className="text-xs"
                      >
                        {serviceStatusLabels[request.status]}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground hidden whitespace-nowrap md:table-cell">
                      {handledByName ?? "—"}
                    </TableCell>
                    <TableCell className="text-muted-foreground hidden whitespace-nowrap xl:table-cell">
                      {formatDate(request.lastMessageAt, { style: "compact" })}
                    </TableCell>
                  </TicketTableRow>
                );
              })
            )}
          </TableBody>
        </Table>
        <TablePagination
          currentPage={page}
          totalPages={totalPages}
          totalCount={totalCount}
          pageSize={pageSize}
          paramName="page"
          sizeParamName="pageSize"
          pageSizeOptions={DEFAULT_PAGE_SIZE_OPTIONS}
        />
      </Card>
    </div>
  );
}
