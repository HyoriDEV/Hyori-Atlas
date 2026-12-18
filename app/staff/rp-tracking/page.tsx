import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ChatCircle } from "@phosphor-icons/react/dist/ssr";

import { requireRole } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import {
  CharacterStatus,
  RegistrationStatus,
  Role,
  SanctionType,
} from "@/lib/generated/prisma/enums";
import { getAllRpTrackingGroups } from "@/lib/services/group-rp-tracking-service";
import { GroupTrackingTable } from "@/components/staff/rp-tracking/group-tracking-table";
import { GroupTrackingFilters } from "@/components/staff/rp-tracking/group-tracking-filters";
import { RpTrackingViewSelector } from "@/components/staff/rp-tracking/rp-tracking-view-selector";
import type { PlayerOption } from "@/components/player-select";

export const metadata: Metadata = {
  title: "Suivi RP et Narration",
};
import { rpTrackingStaffRoles } from "@/lib/navigation";
import {
  DEFAULT_RP_TRACKING_SORT,
  DEFAULT_RP_TRACKING_TAB,
  DEFAULT_RP_TRACKING_WRITING_EDITED_FILTER,
  RP_TRACKING_SORTS,
  RP_TRACKING_TABS,
  RP_TRACKING_WRITING_EDITED_FILTERS,
  RP_TRACKING_WRITING_EDITED_WINDOWS_MS,
  rpTrackingStateLabels,
  type RpTrackingSort,
  type RpTrackingState,
  type RpTrackingTab,
  type RpTrackingWritingEditedFilter,
} from "@/lib/rp-tracking";
import {
  getRpTrackingLastMessages,
  getRpTrackingPlayerContexts,
  getRpTrackingStates,
} from "@/lib/services/rp-tracking-service";
import { formatDate } from "@/lib/date";
import { cn, truncate } from "@/lib/utils";
import {
  getServerPagePrefs,
  checkRedirectWithSavedPrefs,
  resolvePageSize,
  DEFAULT_PAGE_SIZE_OPTIONS,
  type PagePreferences,
} from "@/lib/table-preferences";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { SkinHead } from "@/components/ui/skin-head";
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
import { TicketTableRow } from "@/components/dashboard/ticket-table-row";
import { UnreadDot } from "@/components/ui/unread-dot";
import { ViewTabs } from "@/components/dashboard/view-tabs";
import { RpTrackingFilters } from "@/components/staff/rp-tracking/rp-tracking-filters";
import { MarkHandledButton } from "@/components/staff/rp-tracking/mark-handled-button";
import { PlayerPreviewLink } from "@/components/staff/player-preview-link";
import { serializeStaffPlayerPreview } from "@/lib/staff-player-preview";

const DEFAULT_PAGE_SIZE = 10;
const LAST_MESSAGE_PREVIEW_LENGTH = 52;
const COLUMN_COUNT = 8;

const stateBadgeVariant: Record<RpTrackingState, "default" | "secondary" | "outline"> = {
  pending: "default",
  recent: "secondary",
  dormant: "outline",
  none: "outline",
};

export default async function RpTrackingStaffListPage(props: {
  searchParams: Promise<{
    q?: string;
    tab?: string;
    writingEdited?: string;
    sort?: string;
    page?: string;
    pageSize?: string;
    view?: string;
  }>;
}) {
  const staffUser = await requireRole(rpTrackingStaffRoles);
  const searchParams = await props.searchParams;
  const view = searchParams.view === "groups" ? "groups" : "players";

  const [{ players, counts }, allGroups, rawUsers] = await Promise.all([
    getRpTrackingStates(),
    getAllRpTrackingGroups(),
    prisma.user.findMany({
      where: {
        registrationStatus: RegistrationStatus.WHITELISTED,
        sanctions: {
          none: {
            type: SanctionType.EXCLUSION,
            revokedAt: null,
          },
        },
      },
      select: {
        id: true,
        minecraftUsername: true,
        discordDisplayName: true,
        discordUsername: true,
        discordAvatarUrl: true,
        role: true,
        registrationStatus: true,
        characterSheets: {
          where: { status: CharacterStatus.ACTIVE },
          take: 1,
          select: { name: true, status: true },
        },
      },
      orderBy: { discordDisplayName: "asc" },
    }),
  ]);

  const pendingGroupsCount = allGroups.filter((g) => g.isPending).length;
  const pendingPlayersCount = counts.pending;
  const isPendingListEmpty =
    view === "groups" ? pendingGroupsCount === 0 : pendingPlayersCount === 0;

  const defaultTabForCurrentView: RpTrackingTab = isPendingListEmpty
    ? "handled"
    : DEFAULT_RP_TRACKING_TAB;

  const cookieStore = await cookies();
  const rawSavedPrefs = getServerPagePrefs(cookieStore, "/staff/rp-tracking");
  const savedPrefs: PagePreferences = {};
  if (rawSavedPrefs.tab && RP_TRACKING_TABS.includes(rawSavedPrefs.tab as RpTrackingTab)) {
    savedPrefs.tab = rawSavedPrefs.tab;
  }
  // Si la liste "À traiter" est vide, basculer vers "handled" pour éviter un clic superflu
  if ((!savedPrefs.tab || savedPrefs.tab === "pending") && isPendingListEmpty) {
    savedPrefs.tab = "handled";
  }
  if (
    rawSavedPrefs.writingEdited &&
    RP_TRACKING_WRITING_EDITED_FILTERS.includes(
      rawSavedPrefs.writingEdited as RpTrackingWritingEditedFilter
    )
  ) {
    savedPrefs.writingEdited = rawSavedPrefs.writingEdited;
  }
  if (rawSavedPrefs.sort && RP_TRACKING_SORTS.includes(rawSavedPrefs.sort as RpTrackingSort)) {
    savedPrefs.sort = rawSavedPrefs.sort;
  }
  if (rawSavedPrefs.pageSize) {
    savedPrefs.pageSize = rawSavedPrefs.pageSize;
  }

  const redirectUrl = checkRedirectWithSavedPrefs("/staff/rp-tracking", searchParams, savedPrefs);
  if (redirectUrl) {
    redirect(redirectUrl);
  }

  const query = searchParams.q?.trim() ?? "";
  const page = Math.max(1, parseInt(searchParams.page ?? "1", 10) || 1);
  const pageSize = resolvePageSize(searchParams.pageSize, savedPrefs.pageSize, DEFAULT_PAGE_SIZE);

  const rawTab: RpTrackingTab = RP_TRACKING_TABS.includes(searchParams.tab as RpTrackingTab)
    ? (searchParams.tab as RpTrackingTab)
    : RP_TRACKING_TABS.includes(savedPrefs.tab as RpTrackingTab)
      ? (savedPrefs.tab as RpTrackingTab)
      : defaultTabForCurrentView;

  // Si on est sur "pending" mais que la liste à traiter est vide, basculer instantanément sur "handled"
  const resolvedTab: RpTrackingTab =
    rawTab === "pending" && isPendingListEmpty ? "handled" : rawTab;

  const activeTab: RpTrackingTab =
    view === "groups" && resolvedTab === "none" ? defaultTabForCurrentView : resolvedTab;

  const writingEditedFilter: RpTrackingWritingEditedFilter =
    RP_TRACKING_WRITING_EDITED_FILTERS.includes(
      searchParams.writingEdited as RpTrackingWritingEditedFilter
    )
      ? (searchParams.writingEdited as RpTrackingWritingEditedFilter)
      : RP_TRACKING_WRITING_EDITED_FILTERS.includes(
            savedPrefs.writingEdited as RpTrackingWritingEditedFilter
          )
        ? (savedPrefs.writingEdited as RpTrackingWritingEditedFilter)
        : DEFAULT_RP_TRACKING_WRITING_EDITED_FILTER;

  const sortOption: RpTrackingSort = RP_TRACKING_SORTS.includes(searchParams.sort as RpTrackingSort)
    ? (searchParams.sort as RpTrackingSort)
    : RP_TRACKING_SORTS.includes(savedPrefs.sort as RpTrackingSort)
      ? (savedPrefs.sort as RpTrackingSort)
      : DEFAULT_RP_TRACKING_SORT;

  const availablePlayers: PlayerOption[] = rawUsers.map((u) => ({
    id: u.id,
    minecraftUsername: u.minecraftUsername,
    discordDisplayName: u.discordDisplayName,
    discordUsername: u.discordUsername,
    discordAvatarUrl: u.discordAvatarUrl,
    role: u.role,
    registrationStatus: u.registrationStatus,
    characterName: u.characterSheets[0]?.name ?? null,
    characterSheets: u.characterSheets,
  }));

  const normalizedQuery = query.toLocaleLowerCase("fr");
  let filteredPlayers = players;

  // Filtrage textuel
  if (normalizedQuery) {
    filteredPlayers = filteredPlayers.filter((player) =>
      [player.minecraftUsername, player.discordDisplayName, player.discordUsername].some((name) =>
        name?.toLocaleLowerCase("fr").includes(normalizedQuery)
      )
    );
  }

  // Filtrage par onglet (À traiter, Traités, Sans suivi)
  if (activeTab === "pending") {
    filteredPlayers = filteredPlayers.filter((player) => player.state === "pending");
  } else if (activeTab === "handled") {
    filteredPlayers = filteredPlayers.filter(
      (player) => player.state === "recent" || player.state === "dormant"
    );
  } else if (activeTab === "none") {
    filteredPlayers = filteredPlayers.filter((player) => player.state === "none");
  }

  // Filtrage par date de dernière modification de la trame
  if (writingEditedFilter === "never") {
    filteredPlayers = filteredPlayers.filter((player) => !player.hasWriting);
  } else if (writingEditedFilter !== "all") {
    const windowMs = RP_TRACKING_WRITING_EDITED_WINDOWS_MS[writingEditedFilter] ?? 0;
    // eslint-disable-next-line react-hooks/purity
    const threshold = Date.now() - windowMs;
    filteredPlayers = filteredPlayers.filter((player) => {
      if (!player.writingUpdatedAt) return false;
      const updatedAt = player.writingUpdatedAt.getTime();
      return writingEditedFilter === "stale" ? updatedAt < threshold : updatedAt >= threshold;
    });
  }

  // Tri par date de dernière modification de la trame (sans trame = en bas, ordre d'origine conservé)
  if (sortOption !== "default") {
    const direction = sortOption === "writing_recent" ? -1 : 1;
    filteredPlayers = [...filteredPlayers].sort((a, b) => {
      const aTime = a.writingUpdatedAt?.getTime() ?? null;
      const bTime = b.writingUpdatedAt?.getTime() ?? null;
      if (aTime === null && bTime === null) return 0;
      if (aTime === null) return 1;
      if (bTime === null) return -1;
      return (aTime - bTime) * direction;
    });
  }

  const totalCount = filteredPlayers.length;
  const totalPages = Math.ceil(totalCount / pageSize) || 1;
  const pagePlayers = filteredPlayers.slice((page - 1) * pageSize, page * pageSize);

  // Filtrage et pagination des groupes
  const handledGroupsCount = allGroups.length - pendingGroupsCount;
  let filteredGroups = allGroups;

  if (activeTab === "pending") {
    filteredGroups = filteredGroups.filter((g) => g.isPending);
  } else if (activeTab === "handled") {
    filteredGroups = filteredGroups.filter((g) => !g.isPending);
  }

  if (normalizedQuery) {
    filteredGroups = filteredGroups.filter((g) => {
      const matchName = g.name.toLocaleLowerCase("fr").includes(normalizedQuery);
      const matchDesc = g.description?.toLocaleLowerCase("fr").includes(normalizedQuery) ?? false;
      const matchMember = g.members.some(
        (m) =>
          m.playerName.toLocaleLowerCase("fr").includes(normalizedQuery) ||
          m.minecraftUsername?.toLocaleLowerCase("fr").includes(normalizedQuery) ||
          m.discordUsername.toLocaleLowerCase("fr").includes(normalizedQuery) ||
          m.character?.name.toLocaleLowerCase("fr").includes(normalizedQuery)
      );
      return matchName || matchDesc || matchMember;
    });
  }

  // Filtrage par date de dernière modification de la trame
  if (writingEditedFilter === "never") {
    filteredGroups = filteredGroups.filter((group) => !group.hasWriting);
  } else if (writingEditedFilter !== "all") {
    const windowMs = RP_TRACKING_WRITING_EDITED_WINDOWS_MS[writingEditedFilter] ?? 0;
    // eslint-disable-next-line react-hooks/purity
    const threshold = Date.now() - windowMs;
    filteredGroups = filteredGroups.filter((group) => {
      if (!group.writingUpdatedAt) return false;
      const updatedAt = group.writingUpdatedAt.getTime();
      return writingEditedFilter === "stale" ? updatedAt < threshold : updatedAt >= threshold;
    });
  }

  // Tri par date de dernière modification de la trame (sans trame = en bas, ordre d'origine conservé)
  if (sortOption !== "default") {
    const direction = sortOption === "writing_recent" ? -1 : 1;
    filteredGroups = [...filteredGroups].sort((a, b) => {
      const aTime = a.writingUpdatedAt?.getTime() ?? null;
      const bTime = b.writingUpdatedAt?.getTime() ?? null;
      if (aTime === null && bTime === null) return 0;
      if (aTime === null) return 1;
      if (bTime === null) return -1;
      return (aTime - bTime) * direction;
    });
  }

  const totalGroupsCount = filteredGroups.length;
  const totalGroupPages = Math.ceil(totalGroupsCount / pageSize) || 1;
  const pageGroups = filteredGroups.slice((page - 1) * pageSize, page * pageSize);

  const [contexts, lastMessages] =
    view === "players"
      ? await Promise.all([
          getRpTrackingPlayerContexts(pagePlayers.map((player) => player.playerId)),
          getRpTrackingLastMessages(pagePlayers),
        ])
      : [new Map(), new Map()];

  return (
    <div className="flex flex-col gap-6">
      {/* En-tête avec titre et sélecteur de vue */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="font-heading text-2xl font-semibold">Suivi RP et Narration</h1>
          <p className="text-muted-foreground text-xs sm:text-sm">
            Gérez les échanges narratifs et l&apos;évolution du lore des joueurs et des groupes RP.
          </p>
        </div>

        {/* Sélecteur de vue : Individuels vs Groupes */}
        <RpTrackingViewSelector
          currentView={view}
          pendingGroupsCount={pendingGroupsCount}
          pendingPlayersCount={pendingPlayersCount}
        />
      </div>

      {/* Onglets de statut (ViewTabs) uniformes */}
      <ViewTabs
        mobileSelect
        activeView={activeTab}
        defaultView={defaultTabForCurrentView}
        tabs={
          view === "groups"
            ? [
                { value: "pending", label: "À traiter", count: pendingGroupsCount },
                { value: "handled", label: "Traités", count: handledGroupsCount },
                { value: "all", label: "Tous", count: allGroups.length },
              ]
            : [
                { value: "pending", label: "À traiter", count: counts.pending },
                { value: "handled", label: "Traités", count: counts.recent + counts.dormant },
                { value: "none", label: "Sans suivi", count: counts.none },
                { value: "all", label: "Tous", count: counts.all },
              ]
        }
      />

      {/* Barre d'outils et de filtres */}
      {view === "groups" ? (
        <GroupTrackingFilters
          query={query}
          writingEdited={writingEditedFilter}
          sort={sortOption}
          availablePlayers={availablePlayers}
        />
      ) : (
        <RpTrackingFilters query={query} writingEdited={writingEditedFilter} sort={sortOption} />
      )}

      {/* Tableaux identiques sur la forme */}
      {view === "groups" ? (
        <GroupTrackingTable
          groups={pageGroups}
          totalCount={totalGroupsCount}
          totalPages={totalGroupPages}
          currentPage={page}
          pageSize={pageSize}
          query={query}
          tab={activeTab}
          writingEdited={writingEditedFilter}
          sort={sortOption}
          currentUserId={staffUser.id}
          isAdmin={staffUser.role === Role.ADMIN}
        />
      ) : (
        <Card className="gap-0 overflow-hidden py-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-6">Joueur</TableHead>
                <TableHead>État</TableHead>
                <TableHead className="hidden md:table-cell">Dernier message</TableHead>
                <TableHead className="hidden lg:table-cell">Messages</TableHead>
                <TableHead className="hidden lg:table-cell">Trame écrite</TableHead>
                <TableHead className="hidden xl:table-cell">Dernière connexion</TableHead>
                <TableHead className="hidden md:table-cell">Dernière activité</TableHead>
                <TableHead className="w-12 pr-6 text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pagePlayers.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={COLUMN_COUNT}
                    className="text-muted-foreground py-10 text-center text-sm"
                  >
                    {query ||
                    writingEditedFilter !== DEFAULT_RP_TRACKING_WRITING_EDITED_FILTER ||
                    sortOption !== DEFAULT_RP_TRACKING_SORT
                      ? "Aucun joueur ne correspond aux filtres sélectionnés."
                      : activeTab === "pending"
                        ? "Aucun suivi à traiter actuellement."
                        : activeTab === "handled"
                          ? "Aucun suivi traité."
                          : "Aucun joueur sans suivi."}
                  </TableCell>
                </TableRow>
              ) : (
                pagePlayers.map((player) => {
                  const context = contexts.get(player.playerId);
                  const trackingHref = `/staff/rp-tracking/${player.playerId}`;
                  const lastMessage = player.conversationId
                    ? lastMessages.get(player.conversationId)
                    : undefined;
                  const isPending = player.state === "pending";
                  const lastMessageAuthor = lastMessage
                    ? lastMessage.authorId === staffUser.id
                      ? "Moi"
                      : (lastMessage.authorName ?? "Inconnu")
                    : null;
                  const lastMessageText = lastMessage
                    ? lastMessage.body
                      ? truncate(
                          lastMessage.body.replace(/\s+/g, " "),
                          LAST_MESSAGE_PREVIEW_LENGTH,
                          "..."
                        )
                      : lastMessage.hasImage
                        ? "Image"
                        : ""
                    : null;
                  const writing = context?.writing;

                  return (
                    <TicketTableRow key={player.playerId} href={trackingHref}>
                      <TableCell className="relative py-3 pl-6">
                        {isPending && (
                          <UnreadDot placement="table" title="Réponse du staff attendue" />
                        )}
                        <PlayerPreviewLink
                          href={trackingHref}
                          preview={
                            context?.character ??
                            serializeStaffPlayerPreview(RegistrationStatus.WHITELISTED)
                          }
                          className="inline-flex items-center gap-2"
                        >
                          {player.minecraftUsername ? (
                            <SkinHead
                              aria-hidden="true"
                              size="sm"
                              username={player.minecraftUsername}
                            />
                          ) : (
                            <Avatar aria-hidden="true" size="sm">
                              <AvatarImage src={player.discordAvatarUrl ?? undefined} alt="" />
                              <AvatarFallback>
                                {player.playerName.charAt(0).toUpperCase()}
                              </AvatarFallback>
                            </Avatar>
                          )}
                          <span className="flex min-w-0 flex-col">
                            <span className={isPending ? "font-semibold" : "font-medium"}>
                              {player.playerName}
                            </span>
                            {context?.character?.name && (
                              <span className="text-muted-foreground truncate text-xs">
                                {context.character.name}
                                {context.character.className
                                  ? ` · ${context.character.className}`
                                  : ""}
                              </span>
                            )}
                          </span>
                        </PlayerPreviewLink>
                      </TableCell>
                      <TableCell>
                        {player.isHandledWithoutReply ? (
                          <div className="flex flex-col gap-0.5">
                            <Badge variant="secondary" className="w-fit text-xs font-medium">
                              Traité
                            </Badge>
                            {player.lastHandledByName && (
                              <span className="text-muted-foreground text-[10px]">
                                par {player.lastHandledByName}
                              </span>
                            )}
                          </div>
                        ) : (
                          <Badge
                            variant={stateBadgeVariant[player.state]}
                            className={cn(
                              "text-xs",
                              player.state === "none" && "text-muted-foreground"
                            )}
                          >
                            {rpTrackingStateLabels[player.state]}
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="hidden max-w-md md:table-cell">
                        {lastMessage ? (
                          <span
                            className={cn(
                              "block truncate text-sm",
                              isPending ? "text-foreground/80" : "text-muted-foreground"
                            )}
                          >
                            {lastMessageAuthor} : {lastMessageText}
                          </span>
                        ) : player.state === "none" ? (
                          <span className="text-muted-foreground/60 text-xs italic">
                            Suivi non démarré
                          </span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell className="text-muted-foreground hidden lg:table-cell">
                        <span className="inline-flex items-center gap-1.5">
                          <ChatCircle className="size-3.5" />
                          {player.messageCount}
                        </span>
                      </TableCell>
                      <TableCell className="text-muted-foreground hidden whitespace-nowrap lg:table-cell">
                        {writing && writing.chapterCount > 0 ? (
                          <div className="flex flex-col items-start gap-1">
                            <Badge variant="outline" className="text-xs font-normal">
                              {writing.chapterCount} chap. ·{" "}
                              {writing.wordCount.toLocaleString("fr-FR")} mot
                              {writing.wordCount > 1 ? "s" : ""}
                            </Badge>
                            {writing.lastUpdatedAt && (
                              <span className="text-muted-foreground text-xs">
                                Modifiée :{" "}
                                {formatDate(writing.lastUpdatedAt, {
                                  style: "chat",
                                  fallback: "—",
                                })}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-muted-foreground/60 text-xs">Aucune trame</span>
                        )}
                      </TableCell>
                      <TableCell className="text-muted-foreground hidden whitespace-nowrap xl:table-cell">
                        {formatDate(context?.lastConnectedAt, {
                          style: "chat",
                          fallback: "Jamais",
                        })}
                      </TableCell>
                      <TableCell className="text-muted-foreground hidden whitespace-nowrap md:table-cell">
                        {formatDate(player.lastActivityAt, { style: "chat", fallback: "—" })}
                      </TableCell>
                      <TableCell className="pr-6 text-right">
                        {player.conversationId &&
                        (player.state === "pending" || player.isHandledWithoutReply) ? (
                          <MarkHandledButton
                            conversationId={player.conversationId}
                            isHandled={player.isHandledWithoutReply}
                            playerName={player.playerName}
                          />
                        ) : null}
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
      )}
    </div>
  );
}
