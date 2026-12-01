import "server-only";

import { getCharacterClassDefinition } from "@/lib/character-classes";
import { CharacterStatus, type RegistrationStatus } from "@/lib/generated/prisma/enums";
import type { Prisma } from "@/lib/generated/prisma/client";

export const staffPlayerPreviewSelect = {
  name: true,
  assignedClass: true,
  status: true,
} satisfies Prisma.CharacterSheetSelect;

type PreviewSheet = Prisma.CharacterSheetGetPayload<{ select: typeof staffPlayerPreviewSelect }>;

export const staffPlayerPreviewSheets = {
  orderBy: { createdAt: "desc" },
  select: staffPlayerPreviewSelect,
} satisfies Prisma.User$characterSheetsArgs;

export type StaffPlayerPreview = {
  name: string | null;
  className: string | null;
  registrationStatus: RegistrationStatus;
};

export function getStaffPlayerPreview(player: {
  registrationStatus: RegistrationStatus;
  characterSheets: PreviewSheet[];
}): StaffPlayerPreview {
  const sheets = player.characterSheets;
  return serializeStaffPlayerPreview(
    player.registrationStatus,
    sheets.find((sheet) => sheet.status === CharacterStatus.ACTIVE) ?? sheets[0]
  );
}

export function serializeStaffPlayerPreview(
  registrationStatus: RegistrationStatus,
  sheet?: PreviewSheet | null
): StaffPlayerPreview {
  const name = sheet?.name.trim();
  return {
    name: name && name.toLocaleLowerCase("fr") !== "nouveau personnage" ? name : null,
    className: sheet?.assignedClass ? getCharacterClassDefinition(sheet.assignedClass).label : null,
    registrationStatus,
  };
}
