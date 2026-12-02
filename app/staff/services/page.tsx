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
  isServiceRequestClosed,
  serviceStatusBadgeVariant,
  serviceStatusLabels,
  serviceTypeShortLabels,
} from "@/lib/service-requests";
import { cn, truncate } from "@/lib/utils";
import {
  CharacterStatus,
  MessageAuthorType,
  RegistrationStatus,
  ServiceRequestStatus,
  ServiceType,
} from "@/lib/generated/prisma/enums";
import type { Prisma } from "@/lib/generated/prisma/client";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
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
import {
  ServicePersonLink,
  servicePersonSelect,
} from "@/components/staff/services/service-person-link";

export const metadata: Metadata = {
  title: "Services",
};

const DEFAULT_PAGE_SIZE = 10;
const LAST_MESSAGE_PREVIEW_LENGTH = 90;

const SERVICE_STATUSES = Object.values(ServiceRequestStatus);
const DEFAULT_STATUS_FILTER = "all";

const SERVICE_TYPE_TABS = [
  { value: ServiceType.CUSTOM_TRAME, label: "Trames" },
  { value: ServiceType.MATERIAL_ORDER, label: "Matériaux" },
  { value: ServiceType.BUILD_PRINT, label: "Prints" },
  { value: ServiceType.CUSTOM_ITEM, label: "Items" },
  { value: ServiceType.DEV_SUGGESTION, label: "Suggestions" },
];
const SERVICE_TYPE_FILTERS = ["all", ...SERVICE_TYPE_TABS.map(({ value }) => value)] as const;
type ServiceTypeFilter = "all" | ServiceType;

function isServiceStatus(value: unknown): value is ServiceRequestStatus {
  return SERVICE_STATUSES.some((status) => status === value);
}

function isServiceTypeFilter(value: unknown): value is ServiceTypeFilter {
  return typeof value === "string" && (SERVICE_TYPE_FILTERS as readonly string[]).includes(value);
}

type PageProps = {
  searchParams: Promise<{
    q?: string;
    status?: string;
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
  delete savedPrefs.tab;
  if (savedPrefs.status && !isServiceStatus(savedPrefs.status)) {
    delete savedPrefs.status;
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
  const statusFilter = isServiceStatus(searchParams.status)
    ? searchParams.status
    : DEFAULT_STATUS_FILTER;
  const typeFilter: ServiceTypeFilter = isServiceTypeFilter(searchParams.type)
    ? searchParams.type
    : "all";

  const typeWhere: Prisma.ServiceRequestWhereInput =
    typeFilter === "all" ? {} : { type: typeFilter };
  const statusWhere: Prisma.ServiceRequestWhereInput =
    statusFilter === DEFAULT_STATUS_FILTER ? {} : { status: statusFilter };
  const orderBy: Prisma.ServiceRequestOrderByWithRelationInput[] = [
    { lastMessageAt: "desc" },
    { id: "desc" },
  ];
  if (statusFilter !== DEFAULT_STATUS_FILTER && isServiceRequestClosed(statusFilter)) {
    orderBy.unshift({ closedAt: { sort: "desc", nulls: "last" } });
  }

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
        where: { AND: [searchWhere, statusWhere] },
        _count: { _all: true },
      }),
      prisma.serviceRequest.findMany({
        where: { AND: [searchWhere, typeWhere, statusWhere] },
        include: {
          player: { select: servicePersonSelect },
          handledBy: { select: { id: true, ...servicePersonSelect } },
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
        orderBy,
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
  const allStatusesCount = statusCounts.reduce((sum, { _count }) => sum + _count._all, 0);

  const countByType = new Map(typeCounts.map((entry) => [entry.type, entry._count._all]));
  const totalForStatus = typeCounts.reduce((sum, entry) => sum + entry._count._all, 0);

  const totalCount =
    statusFilter === DEFAULT_STATUS_FILTER
      ? allStatusesCount
      : (countByStatus.get(statusFilter) ?? 0);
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
                param: "status",
                label: "Statut de la demande",
                value: statusFilter,
                defaultValue: DEFAULT_STATUS_FILTER,
                items: [
                  { value: DEFAULT_STATUS_FILTER, label: `Toutes (${allStatusesCount})` },
                  ...SERVICE_STATUSES.map((status) => ({
                    value: status,
                    label: `${serviceStatusLabels[status]} (${countByStatus.get(status) ?? 0})`,
                  })),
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
          { value: "all", label: "Tous", count: totalForStatus },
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
              <TableHead>Catégorie</TableHead>
              <TableHead>Joueur</TableHead>
              <TableHead className="hidden md:table-cell">Suivie par</TableHead>
              <TableHead>Statut</TableHead>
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
                const href = `/staff/services/${request.id}`;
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
                        <span
                          className={cn("truncate", isUnread ? "font-semibold" : "font-medium")}
                          title={request.title}
                        >
                          {request.title}
                        </span>
                        <span
                          className={cn(
                            "truncate text-xs",
                            isUnread && lastMessage ? "text-foreground/80" : "text-muted-foreground"
                          )}
                        >
                          {lastMessage
                            ? `${lastMessageAuthor} : ${lastMessageText}`
                            : "Aucun message envoyé"}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary" className="text-xs">
                        {serviceTypeShortLabels[request.type]}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <ServicePersonLink href={href} person={request.player} />
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      {request.handledBy ? (
                        <ServicePersonLink
                          href={`/staff/atlas/${request.handledBy.id}`}
                          person={request.handledBy}
                        />
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={serviceStatusBadgeVariant(request.status)}
                        className="text-xs"
                      >
                        {serviceStatusLabels[request.status]}
                      </Badge>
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
