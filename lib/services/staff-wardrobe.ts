import "server-only";

import type { Prisma } from "@/lib/generated/prisma/client";
import { CharacterStatus } from "@/lib/generated/prisma/enums";
import { prisma } from "@/lib/prisma";
import { normalizeMinecraftUuid } from "@/lib/services/minecraft-service";

export const staffWardrobeSkins = {
  orderBy: [{ active: "desc" }, { createdAt: "desc" }, { id: "asc" }],
  select: { id: true, name: true, url: true, model: true, active: true, createdAt: true },
} satisfies NonNullable<Prisma.CharacterSheetSelect["wardrobeSkins"]>;

const wardrobeSheets = {
  where: { wardrobeSkins: { some: {} } },
  orderBy: [{ createdAt: "desc" }, { id: "asc" }],
  select: {
    id: true,
    name: true,
    status: true,
    wardrobeSkins: staffWardrobeSkins,
  },
} satisfies NonNullable<Prisma.UserSelect["characterSheets"]>;

export type StaffWardrobeSheet = Prisma.CharacterSheetGetPayload<{
  select: typeof wardrobeSheets.select;
}>;

const playerIdentity = {
  id: true,
  minecraftUsername: true,
  discordDisplayName: true,
} satisfies Prisma.UserSelect;

function playerSearch(q: string): Prisma.UserWhereInput {
  const match = { contains: q, mode: "insensitive" } as const;
  return {
    OR: [
      { minecraftUsername: match },
      { discordDisplayName: match },
      { discordUsername: match },
      { characterSheets: { some: { name: match } } },
    ],
  };
}

const visibleEvent = { action: { not: "reserve" } } satisfies Prisma.WardrobeEventWhereInput;

export async function listStaffWardrobes(q: string, requestedPage: number, pageSize: number) {
  const where: Prisma.UserWhereInput = q
    ? playerSearch(q)
    : {
        OR: [
          { wardrobeSuspended: true },
          { characterSheets: { some: { wardrobeSkins: { some: {} } } } },
          { wardrobeEvents: { some: visibleEvent } },
        ],
      };
  const totalCount = await prisma.user.count({ where });
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const page = Math.min(requestedPage, totalPages);
  const players = await prisma.user.findMany({
    where,
    orderBy: [
      { wardrobeSuspended: "desc" },
      { minecraftUsername: "asc" },
      { discordDisplayName: "asc" },
      { id: "asc" },
    ],
    skip: (page - 1) * pageSize,
    take: pageSize,
    select: {
      ...playerIdentity,
      wardrobeSuspended: true,
      characterSheets: {
        where: { status: CharacterStatus.ACTIVE },
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { name: true },
      },
    },
  });
  return { players, page, totalPages, totalCount };
}

export function getStaffWardrobe(playerId: string) {
  return prisma.user.findUnique({
    where: { id: playerId },
    select: {
      ...playerIdentity,
      registrationStatus: true,
      wardrobeSuspended: true,
      characterSheets: wardrobeSheets,
    },
  });
}

export async function listStaffWardrobeEvents({
  playerId,
  q,
  action,
  requestedPage,
  pageSize,
}: {
  playerId: string;
  q: string;
  action: string;
  requestedPage: number;
  pageSize: number;
}) {
  const where: Prisma.WardrobeEventWhereInput = {
    ...visibleEvent,
    ...(action && { action }),
    ...(playerId && { userId: playerId }),
    ...(q && { user: playerSearch(q) }),
  };
  const [totalCount, player] = await Promise.all([
    prisma.wardrobeEvent.count({ where }),
    playerId ? prisma.user.findUnique({ where: { id: playerId }, select: playerIdentity }) : null,
  ]);
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const page = Math.min(requestedPage, totalPages);
  const events = await prisma.wardrobeEvent.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: (page - 1) * pageSize,
    take: pageSize,
    select: {
      id: true,
      user: { select: playerIdentity },
      sheetId: true,
      source: true,
      action: true,
      name: true,
      actorId: true,
      createdAt: true,
    },
  });

  const sheetIds = new Set<string>();
  const actorIds = new Set<string>();
  const actorUuids = new Set<string>();
  for (const event of events) {
    if (event.sheetId) sheetIds.add(event.sheetId);
    if (!event.actorId) continue;
    if (event.source === "Staff") actorIds.add(event.actorId);
    if (event.source === "Staff en jeu") {
      const uuid = normalizeMinecraftUuid(event.actorId);
      if (uuid) actorUuids.add(uuid);
    }
  }

  const [sheets, actors] = await Promise.all([
    sheetIds.size
      ? prisma.characterSheet.findMany({
          where: { id: { in: [...sheetIds] } },
          select: { id: true, name: true },
        })
      : [],
    actorIds.size || actorUuids.size
      ? prisma.user.findMany({
          where: {
            OR: [{ id: { in: [...actorIds] } }, { minecraftUuid: { in: [...actorUuids] } }],
          },
          select: { ...playerIdentity, minecraftUuid: true },
        })
      : [],
  ]);
  const sheetNames = new Map(sheets.map((sheet) => [sheet.id, sheet.name]));
  const actorNames = new Map<string, string>();
  for (const actor of actors) {
    const name = actor.minecraftUsername ?? actor.discordDisplayName;
    actorNames.set(actor.id, name);
    if (actor.minecraftUuid) actorNames.set(actor.minecraftUuid, name);
  }

  return {
    events: events.map((event) => ({
      ...event,
      character: event.sheetId
        ? (sheetNames.get(event.sheetId) ?? "Personnage indisponible")
        : null,
      actor: event.actorId
        ? actorNames.get(
            event.source === "Staff en jeu"
              ? (normalizeMinecraftUuid(event.actorId) ?? event.actorId)
              : event.actorId
          )
        : undefined,
    })),
    player,
    page,
    totalPages,
    totalCount,
  };
}
