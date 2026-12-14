import "server-only";
import { prisma } from "@/lib/prisma";
import type { Prisma, WardrobeSkin } from "@/lib/generated/prisma/client";
import { enqueuePluginAction } from "./plugin-action-service";

export class WardrobeError extends Error {}
export class WardrobeCooldownError extends WardrobeError {
  constructor(readonly remainingSeconds: number) {
    super("Patiente encore " + remainingSeconds + " s avant de changer de skin.");
  }
}
type Tx = Prisma.TransactionClient;
const skinFields = {
  id: true,
  name: true,
  model: true,
  active: true,
  url: true,
  hash: true,
  value: true,
  signature: true,
} as const;

export async function wardrobe(userId: string, web: boolean, db: Tx = prisma) {
  // The web switch never gates the authenticated Minecraft routes.
  const settings = web
    ? await db.globalSettings.findUnique({
        where: { id: "global" },
        select: { wardrobeEnabled: true, wardrobeLimit: true },
      })
    : null;
  if (web && !settings?.wardrobeEnabled)
    throw new WardrobeError("La garde-robe est fermée sur Atlas.");
  const user = await db.user.findUnique({
    where: { id: userId },
    select: {
      minecraftUuid: true,
      minecraftUsername: true,
      minecraftSkinUrl: true,
      minecraftSkinModel: true,
      registrationStatus: true,
      wardrobeSuspended: true,
    },
  });
  if (!user?.minecraftUuid || user.registrationStatus !== "WHITELISTED" || user.wardrobeSuspended)
    throw new WardrobeError("Ta garde-robe est indisponible.");
  const sheet = await db.characterSheet.findFirst({
    where: { playerId: userId, status: "ACTIVE" },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      wardrobeSkins: { select: skinFields, orderBy: { createdAt: "asc" } },
    },
  });
  if (!sheet) throw new WardrobeError("Aucun personnage actif.");
  return {
    limit: settings?.wardrobeLimit ?? 0,
    uuid: user.minecraftUuid,
    user,
    sheetId: sheet.id,
    character: sheet.name,
    skins: sheet.wardrobeSkins,
  };
}

export function skinName(input: string) {
  const name = input.trim().replace(/ +/g, " ");
  if (!/^[\p{L}\p{N}][\p{L}\p{N} _'-]{0,31}$/u.test(name))
    throw new WardrobeError("Choisis un nom de 1 à 32 caractères, sans symbole spécial.");
  return name;
}
type Change =
  | { action: "apply" | "reset" | "delete"; id: string }
  | { action: "rename"; id: string; name: string }
  | {
      action: "upload";
      skin: Pick<WardrobeSkin, "name" | "model" | "hash" | "url" | "value" | "signature">;
    }
  | { action: "reserve" };
type Source = "Atlas" | "Minecraft";

async function lock(db: Tx, userId: string) {
  await db.$queryRaw`SELECT "id" FROM "users" WHERE "id" = ${userId} FOR UPDATE`;
}

export async function changeWardrobe(
  userId: string,
  source: Source,
  sheetId: string,
  change: Change,
  expectedUuid?: string,
  adminUuid?: string,
  cooldownSeconds?: number
) {
  return prisma.$transaction(async (db) => {
    await lock(db, userId);
    const { uuid, skins, limit, sheetId: current } = await wardrobe(userId, source === "Atlas", db);
    if (current !== sheetId || (expectedUuid && uuid !== expectedUuid))
      throw new WardrobeError("Personnage modifié. Rouvre la garde-robe.");
    const target = "id" in change ? skins.find((s) => s.id === change.id) : undefined;
    const active = skins.find((s) => s.active);
    let name = target?.name ?? null;
    let sync = false;
    let addedId: string | undefined;
    const action = change.action;
    if (source === "Atlas" && (action === "apply" || action === "reset"))
      throw new WardrobeError("Action réservée au jeu.");
    if ("id" in change && action !== "reset" && !target)
      throw new WardrobeError("Skin introuvable.");
    if (action === "rename" || action === "upload") {
      name = skinName(action === "rename" ? change.name : change.skin.name);
      const normalized = name.toLowerCase();
      if (skins.some((s) => s.id !== target?.id && s.name.toLowerCase() === normalized))
        throw new WardrobeError("Ce nom est déjà utilisé.");
    }
    if (action === "reserve" || action === "upload") {
      if (skins.length >= limit) throw new WardrobeError("Ta garde-robe est pleine.");
      if (action === "reserve") {
        const last = await db.wardrobeEvent.findFirst({
          where: { userId, action, createdAt: { gt: new Date(Date.now() - 10000) } },
        });
        if (last) throw new WardrobeError("Patiente 10 secondes entre deux imports.");
      } else {
        if (skins.some((s) => s.hash === change.skin.hash))
          throw new WardrobeError("Ce skin existe déjà.");
        addedId = (await db.wardrobeSkin.create({ data: { sheetId, ...change.skin } })).id;
      }
    } else if (action === "rename") {
      await db.wardrobeSkin.update({ where: { id: change.id }, data: { name: change.name } });
    } else if (action === "delete") {
      if (target?.active) throw new WardrobeError("Retire ce skin en jeu avant de le supprimer.");
      await db.wardrobeSkin.delete({ where: { id: change.id } });
    } else {
      if ((action === "apply" && target?.active) || (action === "reset" && !active)) return;
      const delay = cooldownSeconds ?? (action === "apply" ? 30 : 0);
      if (delay > 0 && !adminUuid) {
        const last = await db.wardrobeEvent.findFirst({
          where: { userId, action: { in: cooldownSeconds === undefined ? ["apply"] : ["apply", "reset"] } },
          orderBy: { createdAt: "desc" },
        });
        const wait = last ? Math.ceil((last.createdAt.getTime() + delay * 1000 - Date.now()) / 1000) : 0;
        if (wait > 0) throw new WardrobeCooldownError(wait);
      }
      if (active)
        await db.wardrobeSkin.update({ where: { id: active.id }, data: { active: false } });
      if (action === "apply")
        await db.wardrobeSkin.update({ where: { id: change.id }, data: { active: true } });
      sync = true;
    }
    await db.wardrobeEvent.create({
      data: {
        userId,
        sheetId,
        source: adminUuid ? "Staff en jeu" : source,
        actorId: adminUuid,
        action,
        name,
      },
    });
    if (sync) await enqueuePluginAction("SKIN_UPDATE", uuid, {}, db);
    return addedId;
  });
}

export async function moderate(
  userId: string,
  actorId: string,
  action: "suspend" | "resume" | "delete",
  id: string
) {
  await prisma.$transaction(async (db) => {
    await lock(db, userId);
    const user = await db.user.findUniqueOrThrow({
      where: { id: userId },
      select: { minecraftUuid: true },
    });
    let name: string | null = null;
    let sheetId: string | null = null;
    if (action === "delete") {
      const skin = await db.wardrobeSkin.findFirstOrThrow({
        where: { id, sheet: { playerId: userId } },
      });
      name = skin.name;
      sheetId = skin.sheetId;
      await db.wardrobeSkin.delete({ where: { id } });
    } else {
      await db.user.update({
        where: { id: userId },
        data: { wardrobeSuspended: action === "suspend" },
      });
      if (action === "suspend")
        await db.wardrobeSkin.updateMany({
          where: { sheet: { playerId: userId }, active: true },
          data: { active: false },
        });
    }
    await db.wardrobeEvent.create({
      data: { userId, sheetId, actorId, source: "Staff", action, name },
    });
    if (user.minecraftUuid) await enqueuePluginAction("SKIN_UPDATE", user.minecraftUuid, {}, db);
  });
}
