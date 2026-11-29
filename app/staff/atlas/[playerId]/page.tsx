import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { requireRole } from "@/lib/dal";
import { ticketAccessWhere } from "@/lib/ticket-access";
import { prisma } from "@/lib/prisma";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ playerId: string }>;
}): Promise<Metadata> {
  const { playerId } = await params;
  const player = await prisma.user.findUnique({
    where: { id: playerId },
    select: { minecraftUsername: true, discordDisplayName: true, discordUsername: true },
  });

  const playerName =
    player?.minecraftUsername || player?.discordDisplayName || player?.discordUsername;
  return {
    title: playerName ? `Fiche de ${playerName}` : "Fiche joueur",
  };
}
import { formatDate } from "@/lib/date";
import {
  characterSheetStatusBadgeVariant,
  registrationStatusBadgeVariant,
  retentionAlertBadgeConfig,
} from "@/lib/atlas-status";
import { getPlayerRetentionStatus } from "@/lib/services/statistics/retention-stats";
import {
  CharacterSheetStatus,
  CharacterStatus,
  ConversationType,
  InterviewBookingStatus,
  MessageAuthorType,
  RegistrationStatus,
  Role,
  SanctionSource,
  SanctionType,
} from "@/lib/generated/prisma/enums";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ChatCircle, DownloadSimple } from "@phosphor-icons/react/dist/ssr";
import {
  characterSheetReviewerRoles,
  characterSheetStatusLabels,
  interviewBookingStatusLabels,
  registrationStatusLabels,
  staffNavItems,
  whitelistRoles,
} from "@/lib/navigation";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { SkinHead } from "@/components/ui/skin-head";
import { CopyButton } from "@/components/player/copy-button";
import { AtlasBackButton } from "@/components/dashboard/atlas-back-button";
import { AtlasPromoteButton } from "@/components/dashboard/atlas-promote-button";
import { AtlasRejectWhitelistButton } from "@/components/dashboard/atlas-reject-whitelist-button";
import { AtlasTransferDiscordButton } from "@/components/dashboard/atlas-transfer-discord-button";
import { AtlasCharacterSheetSummary } from "@/components/dashboard/atlas-character-sheet-summary";
import { AtlasClassTransfer } from "@/components/dashboard/atlas-class-transfer";
import { AtlasCharacterTabs } from "@/components/dashboard/atlas-character-tabs";
import { AtlasCreateCharacterDialog } from "@/components/dashboard/atlas-create-character-dialog";
import { AtlasPlayerGroupCard } from "@/components/dashboard/atlas-player-group-card";
import { AtlasStaffNotes } from "@/components/dashboard/atlas-staff-notes";
import { AtlasSanctionCard } from "@/components/dashboard/atlas-sanction-card";
import {
  AtlasTimelineTabs,
  type AtlasLogActor,
  type AtlasLogItem,
  type AtlasSanctionHistoryItem,
  type AtlasSessionBlock,
} from "@/components/dashboard/atlas-timeline-tabs";
import { getGameSessionStats } from "@/lib/services/game-session-service";
import { getActiveBan, listSanctions } from "@/lib/services/sanction-service";

const sanctionTypeLabels: Record<SanctionType, string> = {
  [SanctionType.WARNING]: "Avertissement",
  [SanctionType.SUSPENSION]: "Suspension",
  [SanctionType.EXCLUSION]: "Exclusion",
};

function formatPlaytime(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes} min`;
  return minutes > 0 ? `${hours} h ${minutes} min` : `${hours} h`;
}

export default async function AtlasPlayerPage({
  params,
  searchParams,
}: {
  params: Promise<{ playerId: string }>;
  searchParams: Promise<{ sheetId?: string }>;
}) {
  const { playerId } = await params;
  const { sheetId } = await searchParams;
  const item = staffNavItems.find((i) => i.href === "/staff/atlas")!;
  const staffUser = await requireRole(item.roles);

  const [player, allGroups, sanctions, activeBan, sessionStats, rpTrackingConv, chapterCount, retentionStatus] =
    await Promise.all([
      prisma.user.findUnique({
        where: { id: playerId },
        include: {
          rpGroup: {
            include: {
              members: {
                select: {
                  id: true,
                  discordDisplayName: true,
                  minecraftUsername: true,
                  discordAvatarUrl: true,
                  registrationStatus: true,
                  characterSheets: {
                    where: { status: CharacterStatus.ACTIVE },
                    take: 1,
                    select: {
                      name: true,
                      reviewStatus: true,
                      assignedClass: true,
                      primaryClassId: true,
                      secondaryClassId: true,
                    },
                  },
                },
                orderBy: { createdAt: "asc" },
              },
            },
          },
          characterSheets: {
            orderBy: { createdAt: "desc" },
            include: {
              classTransfers: {
                orderBy: { createdAt: "desc" },
                take: 1,
                select: {
                  id: true,
                  toClass: true,
                  error: true,
                  dmUncertain: true,
                  finishedAt: true,
                  supersededAt: true,
                },
              },
              primaryClass: true,
              primaryRole: true,
              secondaryClass: true,
              secondaryRole: true,
              reviewHistory: {
                orderBy: { createdAt: "desc" },
                include: { author: true },
              },
            },
          },
          interviewBookings: {
            orderBy: { createdAt: "desc" },
            include: { slot: true, reviewer: true },
          },
          registrationHistory: {
            orderBy: { createdAt: "asc" },
            include: { author: true },
          },
          tickets: { where: ticketAccessWhere(staffUser), orderBy: { createdAt: "desc" } },
          staffNotes: { orderBy: { createdAt: "desc" }, include: { author: true } },
        },
      }),
      prisma.rpGroup.findMany({
        select: {
          id: true,
          name: true,
          _count: { select: { members: true } },
        },
        orderBy: { name: "asc" },
      }),
      listSanctions(playerId),
      getActiveBan(playerId),
      getGameSessionStats(playerId),
      prisma.conversation.findFirst({
        where: {
          type: ConversationType.RP_TRACKING,
          members: { some: { userId: playerId } },
        },
        select: {
          id: true,
          lastHandledAt: true,
          messages: {
            orderBy: { createdAt: "desc" },
            take: 10,
            select: {
              authorType: true,
              createdAt: true,
            },
          },
        },
      }),
      prisma.chapter.count({
        where: {
          playerId,
        },
      }),
      getPlayerRetentionStatus(playerId),
    ]);

  if (!player || player.registrationStatus === RegistrationStatus.REJECTED) {
    notFound();
  }

  const playerName = player.minecraftUsername ?? player.discordDisplayName;
  const isExcluded = Boolean(activeBan && activeBan.type === SanctionType.EXCLUSION);

  const lastPlayerMessage = rpTrackingConv?.messages.find(
    (m) => m.authorType === MessageAuthorType.PLAYER
  );
  const lastStaffMessage = rpTrackingConv?.messages.find(
    (m) => m.authorType === MessageAuthorType.STAFF
  );

  const lastPlayerTime = lastPlayerMessage ? new Date(lastPlayerMessage.createdAt).getTime() : 0;
  const lastStaffTime = lastStaffMessage ? new Date(lastStaffMessage.createdAt).getTime() : 0;
  const lastHandledTime = rpTrackingConv?.lastHandledAt
    ? new Date(rpTrackingConv.lastHandledAt).getTime()
    : 0;

  const isPendingRpTracking = Boolean(
    lastPlayerTime > 0 && lastStaffTime < lastPlayerTime && lastHandledTime < lastPlayerTime
  );

  const activeSheet = player.characterSheets.find((s) => s.status === CharacterStatus.ACTIVE);
  const sheet =
    (sheetId ? player.characterSheets.find((s) => s.id === sheetId) : null) ??
    activeSheet ??
    player.characterSheets[0] ??
    null;

  const whitelistInProgressAt = player.registrationHistory.find(
    (entry) => entry.status === RegistrationStatus.WHITELIST_IN_PROGRESS
  )?.createdAt;
  const whitelistedAt = player.registrationHistory.find(
    (entry) => entry.status === RegistrationStatus.WHITELISTED
  )?.createdAt;

  const canManageWhitelist = whitelistRoles.includes(staffUser.role);
  const canPromote =
    canManageWhitelist &&
    sheet?.reviewStatus === CharacterSheetStatus.VALIDATED &&
    player.registrationStatus !== RegistrationStatus.WHITELISTED;
  const isAdmin = staffUser.role === Role.ADMIN;
  const canRefuse =
    canManageWhitelist && player.registrationStatus === RegistrationStatus.WHITELIST_IN_PROGRESS;
  const canReviewSheet = characterSheetReviewerRoles.includes(staffUser.role);
  const canManageCharacters = staffUser.role === Role.ADMIN || staffUser.role === Role.RP_TRACKING;
  const canSanction = isAdmin && player.role === Role.PLAYER;
  const canRevokeWhitelist =
    canManageWhitelist && player.registrationStatus === RegistrationStatus.WHITELISTED;
  const latestTransfer = activeSheet?.classTransfers[0];
  const currentTransfer =
    latestTransfer?.toClass === activeSheet?.assignedClass && !latestTransfer?.supersededAt
      ? latestTransfer
      : undefined;

  const now = new Date();
  const sanctionHistory: AtlasSanctionHistoryItem[] = sanctions.map((sanction) => {
    const expired = !!sanction.expiresAt && sanction.expiresAt <= now;
    const details = [
      sanction.source === SanctionSource.GAME ? "Depuis le jeu" : "Depuis l'atlas",
      sanction.expiresAt
        ? `${expired ? "Expirée" : "Expire"} ${formatDate(sanction.expiresAt, { style: "prefix-short", withTime: true, withYear: true }).toLowerCase()}`
        : null,
      sanction.revokedAt
        ? `Levée ${formatDate(sanction.revokedAt, { style: "prefix-short", withTime: true, withYear: true }).toLowerCase()}${sanction.revokedByName ? ` par ${sanction.revokedByName}` : ""}`
        : null,
    ];

    return {
      id: `sanction-${sanction.id}`,
      date: sanction.createdAt,
      title: sanctionTypeLabels[sanction.type],
      actor: sanction.issuedById
        ? { type: "staff", id: sanction.issuedById, name: sanction.issuedByName ?? "Staff" }
        : { type: "staff", name: sanction.issuedByName ?? "Staff" },
      badge: sanction.revokedAt
        ? { label: "Levée", variant: "outline" }
        : expired
          ? { label: "Expirée", variant: "secondary" }
          : { label: "Active", variant: "destructive" },
      reason: sanction.reason,
      metadata: details.filter(Boolean).join(" · "),
    };
  });

  const sessionBlocks: AtlasSessionBlock[] = sessionStats.sessions.map((session) => ({
    id: session.id,
    debut: session.connectedAt,
    fin: session.disconnectedAt,
    dureeMinutes: session.durationMinutes,
    minecraftUsername: session.minecraftUsername,
    ipAddress: session.ipAddress,
    metadata: `${session.minecraftUsername} · IP ${session.ipAddress}`,
  }));

  const logItems: AtlasLogItem[] = [
    ...player.registrationHistory.map((entry) => {
      let actor: AtlasLogActor;
      if (entry.authorId === player.id) {
        actor = { type: "player" };
      } else if (entry.author) {
        actor = {
          type: "staff",
          id: entry.author.id,
          name: entry.author.minecraftUsername ?? entry.author.discordDisplayName,
        };
      } else {
        actor = { type: "system" };
      }

      return {
        id: `status-${entry.id}`,
        date: entry.createdAt,
        title: `Statut d'inscription :`,
        actor,
        badge: {
          label: registrationStatusLabels[entry.status],
          variant: registrationStatusBadgeVariant(entry.status),
        },
      };
    }),
    ...player.characterSheets.flatMap((charSheet) =>
      (charSheet.reviewHistory ?? []).map((entry) => {
        let actor: AtlasLogActor;
        if (entry.authorId === player.id) {
          actor = { type: "player" };
        } else if (entry.author) {
          actor = {
            type: "staff",
            id: entry.author.id,
            name: entry.author.minecraftUsername ?? entry.author.discordDisplayName,
          };
        } else {
          actor = { type: "system" };
        }

        return {
          id: `sheet-review-${entry.id}`,
          date: entry.createdAt,
          title: `Fiche (${charSheet.name || "Sans nom"}) :`,
          actor,
          badge: {
            label: characterSheetStatusLabels[entry.status],
            variant: characterSheetStatusBadgeVariant(entry.status),
          },
        };
      })
    ),
    ...player.tickets.map((ticket) => ({
      id: `ticket-${ticket.id}`,
      date: ticket.createdAt,
      title: "Ticket créé :",
      link: {
        href: `/staff/tickets/${ticket.id}`,
        label: ticket.subject,
        targetBlank: true,
      },
    })),
    ...player.interviewBookings.map((booking) => ({
      id: `booking-${booking.id}`,
      date: booking.createdAt,
      title: "Entretien oral réservé",
      metadata: `Créneau : ${formatDate(booking.slot.startsAt, { style: "prefix-long", withTime: true })}`,
    })),
    ...player.interviewBookings
      .filter((booking) => booking.status !== InterviewBookingStatus.REGISTERED)
      .map((booking) => ({
        id: `booking-review-${booking.id}`,
        date: booking.updatedAt,
        title:
          booking.status === InterviewBookingStatus.ACCEPTED
            ? "Entretien oral validé"
            : "Modifications demandées sur l'entretien",
        actor: booking.reviewer
          ? {
              type: "staff" as const,
              id: booking.reviewer.id,
              name: booking.reviewer.minecraftUsername ?? booking.reviewer.discordDisplayName,
            }
          : { type: "staff" as const, name: "Staff" },
        badge: {
          label: interviewBookingStatusLabels[booking.status],
          variant:
            booking.status === InterviewBookingStatus.ACCEPTED
              ? ("default" as const)
              : ("outline" as const),
        },
        metadata: `Créneau : ${formatDate(booking.slot.startsAt, { style: "prefix-long", withTime: true })}`,
      })),
  ].sort((a, b) => b.date.getTime() - a.date.getTime());

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-3">
        <AtlasBackButton />
        <h1 className="font-heading flex-1 text-lg font-semibold">{playerName}</h1>
        <Badge variant={registrationStatusBadgeVariant(player.registrationStatus)}>
          {registrationStatusLabels[player.registrationStatus]}
        </Badge>
        {retentionStatus !== "HEALTHY" && (() => {
          const cfg = retentionAlertBadgeConfig(retentionStatus);
          return (
            <Badge variant={cfg.variant} className={cn("text-xs", cfg.className)}>
              {cfg.label}
            </Badge>
          );
        })()}
        {canRefuse && <AtlasRejectWhitelistButton playerId={player.id} pseudo={playerName} />}
        {canPromote && (
          <AtlasPromoteButton
            playerId={player.id}
            pseudo={playerName}
            characterSheetId={sheet?.id}
            primaryClass={sheet?.primaryClass ?? null}
            secondaryClass={sheet?.secondaryClass ?? null}
            primaryRole={sheet?.primaryRole ?? null}
            secondaryRole={sheet?.secondaryRole ?? null}
            assignedClass={sheet?.assignedClass ?? null}
            primaryClassId={sheet?.primaryClassId ?? null}
            secondaryClassId={sheet?.secondaryClassId ?? null}
          />
        )}
        {player.registrationStatus === RegistrationStatus.WHITELISTED && !isExcluded && (
          <Link
            href={`/staff/rp-tracking/${player.id}`}
            className={cn(buttonVariants({ variant: "outline", size: "sm" }), "gap-2")}
          >
            <ChatCircle className="size-4" />
            <span>Suivi RP</span>
            {isPendingRpTracking && (
              <Badge variant="destructive" className="ml-0.5 px-1.5 py-0 text-[10px]">
                À traiter
              </Badge>
            )}
          </Link>
        )}
      </div>

      <div className="grid grid-cols-1 items-start gap-4 min-[1600px]:grid-cols-[2fr_minmax(300px,1fr)]">
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Card className="flex flex-row items-center gap-3.5">
              <SkinHead size="2xl" username={player.minecraftUsername ?? undefined} />
              <div className="flex flex-col justify-center gap-1">
                <span className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
                  Minecraft
                </span>
                <div className="flex flex-col justify-center">
                  <span className="text-sm font-medium">{player.minecraftUsername ?? "—"}</span>
                  <div className="text-muted-foreground flex items-center text-xs">
                    <span>UUID: {player.minecraftUuid ?? "—"}</span>
                    {player.minecraftUuid && <CopyButton value={player.minecraftUuid} />}
                  </div>
                  {(player.minecraftUuid || player.minecraftSkinUrl) && (
                    <a
                      href={`/api/staff/skins/${player.id}`}
                      download
                      className={cn(
                        buttonVariants({ variant: "outline", size: "xs" }),
                        "mt-1 w-fit gap-1"
                      )}
                    >
                      <DownloadSimple className="size-3" />
                      <span>Télécharger le skin</span>
                    </a>
                  )}
                </div>
              </div>
            </Card>

            <Card className="flex-row items-center gap-3.5">
              <Avatar size="2xl">
                <AvatarImage
                  src={player.discordAvatarUrl ?? undefined}
                  alt={player.discordDisplayName}
                />
                <AvatarFallback>{player.discordDisplayName.charAt(0).toUpperCase()}</AvatarFallback>
              </Avatar>
              <div className="flex flex-col justify-center gap-1">
                <span className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
                  Discord
                </span>
                <div className="flex flex-col justify-center">
                  <div className="flex items-center gap-1">
                    <span className="text-sm font-medium">
                      {player.discordDisplayName} ({player.discordUsername})
                    </span>
                    {isAdmin && (
                      <AtlasTransferDiscordButton
                        playerId={player.id}
                        currentDiscordId={player.discordId}
                        currentDisplayName={player.discordDisplayName}
                        currentUsername={player.discordUsername}
                        currentAvatarUrl={player.discordAvatarUrl}
                      />
                    )}
                  </div>
                  <div className="text-muted-foreground flex items-center text-xs">
                    <span>ID: {player.discordId}</span>
                    {player.discordId && <CopyButton value={player.discordId} />}
                  </div>
                </div>
              </div>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {player.characterSheets.length > 0 && sheet ? (
              <AtlasCharacterTabs
                playerId={player.id}
                pseudo={playerName}
                characters={player.characterSheets.map((c) => ({
                  id: c.id,
                  name: c.name,
                  status: c.status,
                  reviewStatus: c.reviewStatus,
                  createdAt: c.createdAt,
                }))}
                selectedSheetId={sheet.id}
                canManageCharacters={canManageCharacters}
              />
            ) : (
              <Card className="flex flex-col justify-between gap-4">
                <span className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
                  Personnages
                </span>
                <p className="text-muted-foreground text-xs">Aucun personnage.</p>
                {canManageCharacters && (
                  <div className="flex justify-end">
                    <AtlasCreateCharacterDialog playerId={player.id} pseudo={playerName} />
                  </div>
                )}
              </Card>
            )}

            <AtlasPlayerGroupCard
              playerId={player.id}
              playerPseudo={playerName}
              group={player.rpGroup}
              declaredGroupMembers={sheet?.additionalComments ?? null}
              allGroups={allGroups.map((g) => ({
                id: g.id,
                name: g.name,
                memberCount: g._count.members,
              }))}
              canManageGroups={canManageCharacters}
            />
          </div>

          {(player.registrationStatus === RegistrationStatus.WHITELISTED ||
            activeSheet?.assignedClass) && (
            <AtlasClassTransfer
              playerId={player.id}
              sheetId={activeSheet?.id}
              characterName={activeSheet?.name}
              assignedClass={activeSheet?.assignedClass ?? null}
              canManage={canRevokeWhitelist}
              operation={canRevokeWhitelist ? currentTransfer : undefined}
            />
          )}

          <AtlasCharacterSheetSummary
            sheet={sheet}
            playerId={player.id}
            pseudo={playerName}
            canReview={canReviewSheet}
            rpTracking={
              !isExcluded && rpTrackingConv
                ? { conversationId: rpTrackingConv.id, isPending: isPendingRpTracking }
                : null
            }
            chapterCount={chapterCount}
          />

          <AtlasStaffNotes
            playerId={player.id}
            notes={player.staffNotes}
            currentUserId={staffUser.id}
          />
        </div>

        <div className="flex flex-col gap-4">
          {(canSanction || canRevokeWhitelist) && (
            <AtlasSanctionCard
              playerId={player.id}
              pseudo={playerName}
              canRevokeWhitelist={canRevokeWhitelist}
              canSanction={canSanction}
              activeBan={
                activeBan
                  ? {
                      id: activeBan.id,
                      isExclusion: activeBan.type === SanctionType.EXCLUSION,
                      reason: activeBan.reason,
                      expiresAt: activeBan.expiresAt,
                    }
                  : null
              }
            />
          )}

          <Card className="flex flex-col gap-4">
            <span className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
              Statistiques
            </span>
            <div className="grid grid-cols-1 gap-4 min-[1600px]:grid-cols-2 sm:grid-cols-2 md:grid-cols-3">
              <div className="flex flex-col gap-1">
                <span className="text-muted-foreground text-xs">Inscription site</span>
                <p className="text-sm">
                  {formatDate(player.createdAt, { style: "prefix-short", withTime: true })}
                </p>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-muted-foreground text-xs">Inscription whitelist</span>
                <p className="text-sm">
                  {formatDate(whitelistInProgressAt, { style: "prefix-short", withTime: true })}
                </p>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-muted-foreground text-xs">Acceptation whitelist</span>
                <p className="text-sm">
                  {formatDate(whitelistedAt, { style: "prefix-short", withTime: true })}
                </p>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-muted-foreground text-xs">1ère connexion serveur</span>
                <p className="text-sm">
                  {formatDate(sessionStats.firstConnectedAt, {
                    style: "prefix-short",
                    withTime: true,
                  })}
                </p>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-muted-foreground text-xs">Temps de jeu total</span>
                <p className="text-sm">
                  {sessionStats.sessions.length > 0
                    ? formatPlaytime(sessionStats.totalMinutes)
                    : "—"}
                </p>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-muted-foreground text-xs">Dernière connexion</span>
                <p className="text-sm">
                  {formatDate(sessionStats.lastConnectedAt, {
                    style: "prefix-short",
                    withTime: true,
                  })}
                </p>
              </div>
            </div>
          </Card>

          <AtlasTimelineTabs
            logItems={logItems}
            sanctionHistory={sanctionHistory}
            sessionBlocks={sessionBlocks}
          />
        </div>
      </div>
    </div>
  );
}
