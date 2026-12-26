import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { AtlasFilterToolbar } from "@/components/dashboard/atlas-filters";
import { AtlasTableRow } from "@/components/dashboard/atlas-table-row";
import { TablePagination } from "@/components/dashboard/table-pagination";
import { SortHeader } from "@/components/dashboard/waitlist-sort-controls";
import { PlayerPreviewLink } from "@/components/staff/player-preview-link";
import { Card } from "@/components/ui/card";
import { SkinHead } from "@/components/ui/skin-head";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { CHARACTER_CLASSES } from "@/lib/character-classes";
import { requireRole } from "@/lib/dal";
import { RegistrationStatus } from "@/lib/generated/prisma/enums";
import { staffInactiveWhitelistedItem } from "@/lib/navigation";
import { prisma } from "@/lib/prisma";
import { getLowPlaytimeByWhitelistedUser } from "@/lib/services/game-session-service";
import { getStaffPlayerPreview, staffPlayerPreviewSheets } from "@/lib/staff-player-preview";
import {
  checkRedirectWithSavedPrefs,
  getServerPagePrefs,
  resolvePageSize,
} from "@/lib/table-preferences";

const { href, label, roles } = staffInactiveWhitelistedItem;

export const metadata: Metadata = { title: label };

const columns = [
  { key: "rpName", label: "Nom RP" },
  { key: "minecraft", label: "Pseudo Minecraft" },
  { key: "discord", label: "Pseudo Discord" },
  { key: "assignedClass", label: "Classe attribuée" },
  { key: "playtime", label: "Joué" },
] as const;

const classItems = [
  { value: "ALL", label: "Toutes les classes" },
  ...CHARACTER_CLASSES.map(({ id, label }) => ({ value: id, label })),
  { value: "NONE", label: "Sans classe" },
];

const activityItems = [
  { value: "ALL", label: "Tous les temps de jeu" },
  { value: "NEVER", label: "Jamais" },
  { value: "PLAYED", label: "A déjà joué" },
];

const nameCollator = new Intl.Collator("fr", { sensitivity: "base" });

function formatPlaytime(milliseconds: number): string {
  if (milliseconds === 0) return "Jamais";
  const totalMinutes = Math.floor(milliseconds / 60_000);
  if (totalMinutes === 0) return "< 1 min";
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes} min`;
  return minutes > 0 ? `${hours} h ${minutes} min` : `${hours} h`;
}

export default async function InactiveWhitelistedPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireRole(roles);

  const params = await searchParams;
  const savedPrefs = getServerPagePrefs(await cookies(), href);
  const redirectUrl = checkRedirectWithSavedPrefs(href, params, savedPrefs);
  if (redirectUrl) redirect(redirectUrl);

  const query = typeof params.q === "string" ? params.q.trim() : "";
  const search = query.toLocaleLowerCase("fr");
  const selectedClass = classItems.find((item) => item.value === params.class);
  const classFilter = selectedClass?.value ?? "ALL";
  const className = classFilter === "NONE" ? null : selectedClass?.label;
  const activityFilter =
    activityItems.find((item) => item.value === params.activity)?.value ?? "ALL";
  const selectedSort = columns.find((column) => column.key === params.sort)?.key;
  const sortKey = selectedSort ?? "playtime";
  const sortDirection = selectedSort && params.dir === "desc" ? "desc" : "asc";
  const pageSize = resolvePageSize(
    typeof params.pageSize === "string" ? params.pageSize : undefined,
    savedPrefs.pageSize
  );
  const requestedPage = typeof params.page === "string" ? parseInt(params.page, 10) : 1;
  const hasActiveFilters = Boolean(query || classFilter !== "ALL" || activityFilter !== "ALL");

  const playtimeByUser = await getLowPlaytimeByWhitelistedUser();
  const players = await prisma.user.findMany({
    where: {
      id: { in: [...playtimeByUser.keys()] },
      registrationStatus: RegistrationStatus.WHITELISTED,
    },
    select: {
      id: true,
      minecraftUsername: true,
      discordUsername: true,
      discordDisplayName: true,
      registrationStatus: true,
      characterSheets: staffPlayerPreviewSheets,
    },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
  });

  const rows = players
    .map((player) => {
      const preview = getStaffPlayerPreview(player);
      return {
        id: player.id,
        preview,
        rpName: preview.name,
        minecraft: player.minecraftUsername,
        discord: player.discordUsername,
        discordDisplayName: player.discordDisplayName,
        assignedClass: preview.className,
        playtime: playtimeByUser.get(player.id)!,
      };
    })
    .filter((row) => {
      if (classFilter !== "ALL" && row.assignedClass !== className) return false;
      if (activityFilter === "NEVER" && row.playtime !== 0) return false;
      if (activityFilter === "PLAYED" && row.playtime === 0) return false;

      return (
        !search ||
        [row.rpName, row.minecraft, row.discord, row.discordDisplayName].some((name) =>
          name?.toLocaleLowerCase("fr").includes(search)
        )
      );
    });

  rows.sort((a, b) => {
    const direction = sortDirection === "desc" ? -1 : 1;
    if (sortKey === "playtime") return direction * (a.playtime - b.playtime);
    const left = a[sortKey];
    const right = b[sortKey];
    if (!left) return right ? 1 : 0;
    if (!right) return -1;
    return direction * nameCollator.compare(left, right);
  });

  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const page = Math.min(totalPages, Math.max(1, requestedPage || 1));
  const visibleRows = rows.slice((page - 1) * pageSize, page * pageSize);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-heading text-2xl font-semibold">{label}</h1>
        <AtlasFilterToolbar
          query={query}
          hasActiveSort={Boolean(selectedSort)}
          filters={[
            { name: "class", value: classFilter, label: "Classe attribuée", items: classItems },
            {
              name: "activity",
              value: activityFilter,
              label: "Temps de jeu",
              items: activityItems,
            },
          ]}
        />
      </div>

      <Card className="gap-0 overflow-hidden py-0">
        <Table>
          <TableHeader>
            <TableRow>
              {columns.map((column, index) => (
                <TableHead
                  key={column.key}
                  className={index === 0 ? "pl-6" : undefined}
                  aria-sort={
                    sortKey === column.key
                      ? sortDirection === "asc"
                        ? "ascending"
                        : "descending"
                      : undefined
                  }
                >
                  <SortHeader
                    activeSortKey={sortKey}
                    currentSort={sortDirection}
                    dirParamName="dir"
                    keyParamName="sort"
                    resetParamNames={["page"]}
                    sortKey={column.key}
                    label={column.label}
                  />
                </TableHead>
              ))}
              <TableHead className="w-8" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {visibleRows.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={columns.length + 1}
                  className="text-muted-foreground py-10 text-center text-sm"
                >
                  {hasActiveFilters
                    ? "Aucun joueur ne correspond à ces filtres."
                    : "Aucun joueur whitelisté entre 0 et 5 h de jeu."}
                </TableCell>
              </TableRow>
            ) : (
              visibleRows.map((row) => {
                const playerHref = `/staff/atlas/${row.id}`;

                return (
                  <AtlasTableRow key={row.id} href={playerHref}>
                    <TableCell className="pl-6">
                      <PlayerPreviewLink
                        href={playerHref}
                        preview={row.preview}
                        className="inline-flex items-center gap-2.5 font-medium"
                      >
                        <SkinHead
                          aria-hidden="true"
                          size="sm"
                          username={row.minecraft ?? undefined}
                        />
                        {row.rpName ?? "—"}
                      </PlayerPreviewLink>
                    </TableCell>
                    <TableCell>{row.minecraft ?? "—"}</TableCell>
                    <TableCell>{row.discord}</TableCell>
                    <TableCell>{row.assignedClass ?? "—"}</TableCell>
                    <TableCell className="tabular-nums">{formatPlaytime(row.playtime)}</TableCell>
                  </AtlasTableRow>
                );
              })
            )}
          </TableBody>
        </Table>
        <TablePagination
          currentPage={page}
          totalPages={totalPages}
          totalCount={rows.length}
          pageSize={pageSize}
        />
      </Card>
    </div>
  );
}
