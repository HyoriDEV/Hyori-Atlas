"use server";

import { revalidatePath } from "next/cache";

import { requireRole } from "@/lib/dal";
import { CharacterClass, CharacterStatus, RegistrationStatus } from "@/lib/generated/prisma/enums";
import type { Prisma } from "@/lib/generated/prisma/client";
import { whitelistRoles } from "@/lib/navigation";
import { prisma } from "@/lib/prisma";
import { callDiscordBot } from "@/lib/services/discord-bot-service";

const classes = Object.values(CharacterClass);
const steps = ["roles", ...classes, "dm"];
const stepLabels: Record<string, string> = {
  roles: "Rôles communautaires",
  NOBLE: "Grande Ville",
  PAYSAN: "Village des Paysans",
  PECHEUR: "Village de Pêche",
  MINEUR: "Village des Mines",
  ERUDIT: "Village des Érudits",
  dm: "Message privé",
};

class TransferError extends Error {}

async function lockPlayer(tx: Prisma.TransactionClient, playerId: string) {
  await tx.$queryRaw`SELECT id FROM "users" WHERE id = ${playerId} FOR UPDATE`;
}

async function getEligibleSheet(tx: Prisma.TransactionClient, playerId: string, sheetId: string) {
  const sheet = await tx.characterSheet.findFirst({
    where: {
      id: sheetId,
      playerId,
      status: CharacterStatus.ACTIVE,
      player: { registrationStatus: RegistrationStatus.WHITELISTED },
    },
    select: { id: true, assignedClass: true, player: { select: { discordId: true } } },
  });
  if (!sheet) {
    throw new TransferError("L’action nécessite un personnage actif et un joueur whitelisté.");
  }
  return sheet;
}

async function assertNoRunningTransfer(tx: Prisma.TransactionClient, playerId: string) {
  const running = await tx.classTransfer.findFirst({
    where: { sheet: { playerId }, leaseUntil: { gt: new Date() }, supersededAt: null },
    select: { id: true },
  });
  if (running) throw new TransferError("Une passation Discord est déjà en cours pour ce joueur.");
}

async function runTransfer(playerId: string, sheetId: string, transferId: string, resend: boolean) {
  const transfer = await prisma.$transaction(async (tx) => {
    await lockPlayer(tx, playerId);
    const sheet = await getEligibleSheet(tx, playerId, sheetId);
    const operation = await tx.classTransfer.findFirst({
      where: { id: transferId, sheetId, finishedAt: null, supersededAt: null },
    });
    if (!operation || operation.toClass !== sheet.assignedClass) {
      throw new TransferError("Cette passation ne correspond plus à la classe actuelle.");
    }
    await assertNoRunningTransfer(tx, playerId);
    if (operation.dmUncertain && !resend) {
      throw new TransferError(
        "Confirme le renvoi du message privé dont la livraison est incertaine."
      );
    }
    if (
      !sheet.player.discordId ||
      (operation.discordId && operation.discordId !== sheet.player.discordId)
    ) {
      const error = sheet.player.discordId
        ? "Le compte Discord lié a changé depuis le lancement de cette passation."
        : "Le joueur doit lier un compte Discord avant la reprise.";
      await tx.classTransfer.update({ where: { id: transferId }, data: { error } });
      return null;
    }

    const claimed = await tx.classTransfer.update({
      where: { id: transferId },
      data: {
        discordId: sheet.player.discordId,
        leaseUntil: new Date(Date.now() + 5 * 60_000),
        error: null,
      },
    });
    return { ...claimed, discordId: sheet.player.discordId };
  });

  if (!transfer) return false;
  const where = { id: transferId, leaseUntil: transfer.leaseUntil, supersededAt: null };
  try {
    const errors: string[] = [];
    for (const step of steps) {
      if (transfer.completedSteps.includes(step)) continue;
      const isDm = step === "dm";
      if (isDm && errors.length) break;
      const stillEligible = await prisma.characterSheet.findFirst({
        where: {
          id: sheetId,
          status: CharacterStatus.ACTIVE,
          assignedClass: transfer.toClass,
          player: {
            id: playerId,
            registrationStatus: RegistrationStatus.WHITELISTED,
            discordId: transfer.discordId,
          },
        },
        select: { id: true },
      });
      if (!stillEligible) {
        await prisma.classTransfer.update({
          where,
          data: { error: "Le personnage ou le compte Discord a changé pendant la passation." },
        });
        return false;
      }
      if (isDm) {
        await prisma.classTransfer.update({ where, data: { dmUncertain: true } });
      }
      const result = await callDiscordBot<{
        success: boolean;
        error?: string;
        uncertain?: boolean;
        busy?: boolean;
      }>(
        "/roles/class-transfer",
        "POST",
        {
          operationId: transferId,
          discordId: transfer.discordId,
          fromClass: transfer.fromClass,
          toClass: transfer.toClass,
          step,
        },
        15_000
      );
      if (!result.data?.success) {
        const error = result.data?.error ?? result.error ?? "Réponse du bot indisponible.";
        errors.push(`${stepLabels[step]} · ${error}`);
        await prisma.classTransfer.update({
          where,
          data: {
            error: errors.join(" · "),
            dmUncertain:
              isDm &&
              (!result.data ||
                result.data.uncertain === true ||
                (transfer.dmUncertain && result.data.busy === true)),
          },
        });
        if (step === "roles" || isDm) return false;
        continue;
      }
      await prisma.classTransfer.update({
        where,
        data: { completedSteps: { push: step }, dmUncertain: false },
      });
    }
    if (errors.length) return false;
    await prisma.classTransfer.update({ where, data: { finishedAt: new Date(), error: null } });
    return true;
  } finally {
    await prisma.classTransfer.updateMany({ where, data: { leaseUntil: null } });
  }
}

export async function transferOfficialClass(input: {
  playerId: string;
  sheetId: string;
  fromClass: CharacterClass | null;
  toClass: CharacterClass;
  withDiscord: boolean;
}) {
  const actor = await requireRole(whitelistRoles);
  const { playerId, sheetId, fromClass, toClass, withDiscord } = input;
  if (
    (fromClass !== null && !classes.includes(fromClass)) ||
    !classes.includes(toClass) ||
    fromClass === toClass ||
    typeof withDiscord !== "boolean"
  ) {
    return { error: "Sélectionne une autre classe RP." };
  }

  try {
    const operation = await prisma.$transaction(async (tx) => {
      await lockPlayer(tx, playerId);
      const sheet = await getEligibleSheet(tx, playerId, sheetId);
      await assertNoRunningTransfer(tx, playerId);
      const updated = await tx.characterSheet.updateMany({
        where: { id: sheet.id, status: CharacterStatus.ACTIVE, assignedClass: fromClass },
        data: { assignedClass: toClass },
      });
      if (!updated.count) {
        throw new TransferError("La classe a changé. Recharge la fiche avant de confirmer.");
      }
      await tx.classTransfer.updateMany({
        where: { sheet: { playerId }, supersededAt: null },
        data: { supersededAt: new Date() },
      });
      if (!withDiscord) return null;
      return tx.classTransfer.create({
        data: { sheetId, actorId: actor.id, fromClass, toClass, discordId: sheet.player.discordId },
        select: { id: true },
      });
    });
    if (!operation) return { saved: true };

    try {
      return {
        saved: true,
        discordComplete: await runTransfer(playerId, sheetId, operation.id, false),
      };
    } catch (error) {
      console.error("Passation Discord interrompue", error);
      return { saved: true, discordComplete: false };
    }
  } catch (error) {
    if (error instanceof TransferError) return { error: error.message };
    throw error;
  } finally {
    revalidatePath(`/staff/atlas/${playerId}`);
  }
}

export async function resumeClassTransfer(
  playerId: string,
  sheetId: string,
  transferId: string,
  resend = false
) {
  await requireRole(whitelistRoles);
  try {
    return { discordComplete: await runTransfer(playerId, sheetId, transferId, resend === true) };
  } catch (error) {
    if (error instanceof TransferError) return { error: error.message };
    throw error;
  } finally {
    revalidatePath(`/staff/atlas/${playerId}`);
  }
}
