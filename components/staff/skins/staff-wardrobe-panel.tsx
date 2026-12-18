import { TShirt } from "@phosphor-icons/react/dist/ssr";

import { Badge } from "@/components/ui/badge";
import { StaffSkinPreview } from "@/components/staff/skins/staff-skin-preview";
import { WardrobeModerationButton } from "@/components/staff/skins/wardrobe-moderation-button";
import { formatDate } from "@/lib/date";
import { characterStatusLabels } from "@/lib/navigation";
import type { StaffWardrobeSheet } from "@/lib/services/staff-wardrobe";

export function StaffWardrobePanel({
  playerId,
  playerName,
  suspended,
  canManage,
  sheets,
}: {
  playerId: string;
  playerName: string;
  suspended: boolean;
  canManage: boolean;
  sheets: StaffWardrobeSheet[];
}) {
  const count = sheets.reduce((sum, sheet) => sum + sheet.wardrobeSkins.length, 0);
  const orderedSheets = [...sheets].sort(
    (a, b) => Number(b.status === "ACTIVE") - Number(a.status === "ACTIVE")
  );

  return (
    <div className="@container flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-heading text-sm font-semibold">Garde-robe</h3>
          {suspended && <Badge variant="destructive">Suspendue</Badge>}
          <span className="text-muted-foreground text-xs">
            {count} skin{count === 1 ? "" : "s"}
          </span>
        </div>
        {canManage && (
          <WardrobeModerationButton
            key={`${playerId}-${suspended}`}
            playerId={playerId}
            target={{ action: suspended ? "resume" : "suspend", playerName }}
          />
        )}
      </div>

      {sheets.length === 0 && (
        <div className="text-muted-foreground flex flex-col items-center gap-2 rounded-lg border border-dashed px-4 py-8 text-center text-sm">
          <TShirt className="size-6" aria-hidden />
          <p>Aucun skin enregistré pour ce joueur.</p>
        </div>
      )}

      {orderedSheets.map((sheet) => (
        <section key={sheet.id} className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="text-sm font-semibold">{sheet.name}</h4>
            <Badge variant={sheet.status === "ACTIVE" ? "secondary" : "outline"}>
              {characterStatusLabels[sheet.status]}
            </Badge>
          </div>
          <ul className="grid gap-2 @lg:grid-cols-2">
            {sheet.wardrobeSkins.map((skin) => (
              <li key={skin.id} className="bg-muted/25 flex min-w-0 flex-col rounded-lg border">
                <div className="flex min-w-0 items-center gap-1 pr-1">
                  <StaffSkinPreview name={skin.name} url={skin.url} model={skin.model} />
                  {canManage && (
                    <WardrobeModerationButton
                      playerId={playerId}
                      target={{
                        action: "delete",
                        skinId: skin.id,
                        skinName: skin.name,
                        active: skin.active,
                      }}
                    />
                  )}
                </div>
                <div className="text-muted-foreground flex min-h-8 flex-wrap items-center justify-between gap-1 border-t px-2.5 py-1 text-xs">
                  <time dateTime={skin.createdAt.toISOString()}>
                    Importé{" "}
                    {formatDate(skin.createdAt, {
                      style: "compact",
                      withTime: false,
                      withYear: true,
                    })}
                  </time>
                  {skin.active && <Badge variant="default">Sélectionné</Badge>}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
