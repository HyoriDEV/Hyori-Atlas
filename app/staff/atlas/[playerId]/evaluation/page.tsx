import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { requireRole } from "@/lib/dal";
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
    title: playerName ? `Évaluation de ${playerName}` : "Évaluation de la fiche",
  };
}
import {
  CharacterSheetStatus,
  CharacterStatus,
  RegistrationStatus,
} from "@/lib/generated/prisma/enums";
import {
  characterSheetReviewerRoles,
  characterSheetViewerRoles,
  characterSheetStatusLabels,
} from "@/lib/navigation";
import { characterSheetStatusBadgeVariant } from "@/lib/atlas-status";
import { SKILL_DEFINITIONS, type SkillValues } from "@/lib/character-sheet";
import type { SheetComment } from "@/lib/character-sheet-comments";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AtlasBackButton } from "@/components/dashboard/atlas-back-button";
import { SheetEvaluationWorkspace } from "@/components/dashboard/sheet-evaluation-workspace";
import { MarkdownExportLink } from "@/components/markdown-export-link";
import type { CharacterSheetFieldValues } from "@/components/character-sheet/character-sheet-fields";
import { getPlayerClassesWithStats } from "@/lib/services/player-class-service";
import { PencilSimple } from "@phosphor-icons/react/dist/ssr";

export default async function CharacterSheetEvaluationPage({
  params,
  searchParams,
}: {
  params: Promise<{ playerId: string }>;
  searchParams: Promise<{ sheetId?: string }>;
}) {
  const { playerId } = await params;
  const { sheetId } = await searchParams;
  const staffUser = await requireRole(characterSheetViewerRoles);
  const canEvaluate = characterSheetReviewerRoles.includes(staffUser.role);

  const player = await prisma.user.findUnique({
    where: { id: playerId },
    include: {
      characterSheets: {
        include: {
          comments: { orderBy: { createdAt: "asc" }, include: { author: true } },
        },
      },
    },
  });

  if (!player || player.registrationStatus === RegistrationStatus.REJECTED) {
    notFound();
  }

  const sheet =
    (sheetId ? player.characterSheets.find((s) => s.id === sheetId) : null) ??
    player.characterSheets.find((s) => s.status === CharacterStatus.ACTIVE) ??
    player.characterSheets[0] ??
    null;

  if (!sheet) {
    notFound();
  }

  const playerName = player.minecraftUsername ?? player.discordDisplayName;

  const fieldValues: CharacterSheetFieldValues = {
    name: sheet.name,
    nickname: sheet.nickname ?? "",
    age: String(sheet.age),
    gender: sheet.gender,
    civilStatus: sheet.civilStatus,
    heightCm: String(
      sheet.heightMeters > 10
        ? Math.round(sheet.heightMeters)
        : Math.round(sheet.heightMeters * 100)
    ),
    description: sheet.description,
    background: sheet.background,
    additionalComments: sheet.additionalComments ?? "",
  };

  const skillValues = Object.fromEntries(
    SKILL_DEFINITIONS.map((skill) => [skill.field, sheet[skill.field]])
  ) as SkillValues;

  const comments: SheetComment[] = sheet.comments.map((comment) => ({
    id: comment.id,
    target: comment.target,
    body: comment.body,
    anchor:
      comment.quotedText !== null && comment.anchorStart !== null
        ? {
            quotedText: comment.quotedText,
            anchorStart: comment.anchorStart,
            anchorPrefix: comment.anchorPrefix ?? "",
            anchorSuffix: comment.anchorSuffix ?? "",
          }
        : null,
    authorName: comment.author?.discordDisplayName ?? "Ex-staff",
    createdAt: comment.createdAt.toISOString(),
  }));

  const playerClasses = await getPlayerClassesWithStats();

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <AtlasBackButton href={`/staff/atlas/${player.id}`} />
        <h1 className="font-heading flex-1 text-lg font-semibold">
          {canEvaluate && sheet.reviewStatus === CharacterSheetStatus.PENDING_STAFF
            ? `Évaluation de la fiche de ${playerName}`
            : `Fiche personnage de ${playerName}`}
        </h1>
        <Badge variant={characterSheetStatusBadgeVariant(sheet.reviewStatus)}>
          {characterSheetStatusLabels[sheet.reviewStatus]}
        </Badge>
        <MarkdownExportLink kind="fiche-rp" id={sheet.id} staff />
        {canEvaluate && (
          <Button
            size="sm"
            variant="outline"
            className="h-8 gap-1.5"
            render={
              <Link href={`/staff/atlas/${player.id}/edit?sheetId=${sheet.id}`} prefetch={false} />
            }
          >
            <PencilSimple size={14} />
            Éditer la fiche
          </Button>
        )}
      </div>

      <SheetEvaluationWorkspace
        sheetId={sheet.id}
        playerId={player.id}
        pseudo={playerName}
        status={sheet.reviewStatus}
        sheetUpdatedAt={sheet.updatedAt.toISOString()}
        fieldValues={fieldValues}
        skillValues={skillValues}
        playerClasses={playerClasses}
        affiliation={{
          primaryClassId: sheet.primaryClassId ?? null,
          primaryRoleId: sheet.primaryRoleId ?? null,
          secondaryClassId: sheet.secondaryClassId ?? null,
          secondaryRoleId: sheet.secondaryRoleId ?? null,
        }}
        initialComments={comments}
        canEvaluate={canEvaluate}
      />
    </div>
  );
}
