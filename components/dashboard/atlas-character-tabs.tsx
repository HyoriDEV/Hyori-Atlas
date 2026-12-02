"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CharacterSheetStatus, CharacterStatus } from "@/lib/generated/prisma/enums";
import { characterStatusLabels } from "@/lib/navigation";
import { characterStatusBadgeVariant } from "@/lib/atlas-status";
import { Badge } from "@/components/ui/badge";
import { AtlasOverviewCard } from "@/components/dashboard/atlas-overview-card";
import { AtlasCreateCharacterDialog } from "@/components/dashboard/atlas-create-character-dialog";
import { AtlasCharacterStatusSelect } from "@/components/dashboard/atlas-character-status-select";
import { cn } from "@/lib/utils";

export interface AtlasCharacterItem {
  id: string;
  name: string;
  status: CharacterStatus;
  reviewStatus: CharacterSheetStatus;
  createdAt: Date | string;
}

export function AtlasCharacterTabs({
  playerId,
  pseudo,
  characters,
  selectedSheetId,
  canManageCharacters = false,
}: {
  playerId: string;
  pseudo: string;
  characters: AtlasCharacterItem[];
  selectedSheetId?: string;
  canManageCharacters?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  function handleSelect(sheetId: string) {
    const params = new URLSearchParams(searchParams.toString());
    params.set("sheetId", sheetId);
    router.replace(`${pathname}?${params.toString()}`);
  }

  return (
    <AtlasOverviewCard
      title={`Personnages (${characters.length})`}
      action={
        canManageCharacters && <AtlasCreateCharacterDialog playerId={playerId} pseudo={pseudo} />
      }
    >
      {characters.length === 0 ? (
        <p className="text-muted-foreground text-sm">Aucun personnage.</p>
      ) : (
        <div className="flex flex-col gap-1">
          {characters.map((char) => {
            const isSelected = char.id === selectedSheetId;
            const charName = char.name || "Sans nom";

            return (
              <div
                key={char.id}
                className={cn(
                  "flex min-h-9 items-center gap-2 rounded-md border py-0.5 pr-1 transition-colors",
                  isSelected ? "border-border bg-muted/50" : "hover:bg-muted/30 border-transparent"
                )}
              >
                <button
                  type="button"
                  aria-pressed={isSelected}
                  title={charName}
                  className={cn(
                    "focus-visible:ring-ring min-h-8 min-w-0 flex-1 cursor-pointer truncate rounded-sm px-2 text-left text-sm focus-visible:ring-2",
                    isSelected ? "font-semibold" : "font-medium"
                  )}
                  onClick={() => {
                    if (!isSelected) handleSelect(char.id);
                  }}
                >
                  {charName}
                </button>

                <div className="flex shrink-0 items-center">
                  {canManageCharacters ? (
                    <AtlasCharacterStatusSelect
                      sheetId={char.id}
                      currentStatus={char.status}
                      characterName={charName}
                    />
                  ) : (
                    <Badge
                      variant={characterStatusBadgeVariant(char.status)}
                      className="px-2 py-0.5 text-xs"
                    >
                      {characterStatusLabels[char.status]}
                    </Badge>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </AtlasOverviewCard>
  );
}
