import "server-only";

import { getCharacterClassDefinition } from "@/lib/character-classes";
import { CharacterStatus } from "@/lib/generated/prisma/enums";
import type { Prisma } from "@/lib/generated/prisma/client";
import { characterStatusLabels } from "@/lib/navigation";

export const staffPlayerPreviewSelect = {
  name: true,
  civilStatus: true,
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
  occupation: string | null;
  className: string | null;
  characterStatus: string | null;
};

export function getStaffPlayerPreview(sheets: PreviewSheet[]): StaffPlayerPreview | null {
  return serializeStaffPlayerPreview(
    sheets.find((sheet) => sheet.status === CharacterStatus.ACTIVE) ?? sheets[0]
  );
}

export function serializeStaffPlayerPreview(
  sheet?: PreviewSheet | null
): StaffPlayerPreview | null {
  if (!sheet) return null;

  return {
    name: sheet.name.trim() || null,
    occupation: sheet.civilStatus.trim() || null,
    className: sheet.assignedClass ? getCharacterClassDefinition(sheet.assignedClass).label : null,
    characterStatus:
      sheet.status === CharacterStatus.ACTIVE ? null : characterStatusLabels[sheet.status],
  };
}
