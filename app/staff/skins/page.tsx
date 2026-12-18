import Form from "next/form";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowUpRight,
  CaretRight,
  ClockCounterClockwise,
  MagnifyingGlass,
  TShirt,
} from "@phosphor-icons/react/dist/ssr";

import { TablePagination } from "@/components/dashboard/table-pagination";
import { StaffWardrobePanel } from "@/components/staff/skins/staff-wardrobe-panel";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { SkinHead } from "@/components/ui/skin-head";
import { requireRole } from "@/lib/dal";
import { formatDate } from "@/lib/date";
import { RegistrationStatus, Role } from "@/lib/generated/prisma/enums";
import { staffSkinsItem } from "@/lib/navigation";
import {
  getStaffWardrobe,
  listStaffWardrobeEvents,
  listStaffWardrobes,
} from "@/lib/services/staff-wardrobe";
import { cn } from "@/lib/utils";

export const metadata = { title: "Skins" };

const path = staffSkinsItem.href;
const actionLabels: Record<string, string> = {
  upload: "Import",
  apply: "Sélection",
  reset: "Retour au skin officiel",
  rename: "Renommage",
  delete: "Suppression",
  suspend: "Suspension",
  resume: "Réactivation",
};
const sourceLabels: Record<string, string> = {
  Atlas: "Atlas",
  Minecraft: "En jeu",
  Staff: "Staff sur Atlas",
  "Staff en jeu": "Staff en jeu",
};

type SearchParams = Record<string, string | string[] | undefined>;

function searchValue(params: SearchParams, key: string, limit: number) {
  const value = params[key];
  return typeof value === "string" ? value.trim().slice(0, limit) : "";
}

function skinHref({
  q,
  player,
  journal,
  page,
}: {
  q?: string;
  player?: string;
  journal?: boolean;
  page?: number;
} = {}) {
  const params = new URLSearchParams();
  if (journal) params.set("view", "journal");
  if (q) params.set("q", q);
  if (player) params.set("player", player);
  if (page && page > 1) params.set("page", String(page));
  return params.size ? `${path}?${params}` : path;
}

export default async function StaffSkinsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const staff = await requireRole(staffSkinsItem.roles);
  const params = await searchParams;
  const q = searchValue(params, "q", 80);
  const playerId = searchValue(params, "player", 128);
  const journal = params.view === "journal";
  const action = searchValue(params, "action", 20);
  const rawPage = Number(searchValue(params, "page", 16));
  const requestedPage = Number.isSafeInteger(rawPage) && rawPage > 0 ? rawPage : 1;

  return (
    <div className="space-y-5">
      <header className="space-y-0.5">
        <h1 className="font-heading text-2xl font-semibold">Skins</h1>
        <p className="text-muted-foreground text-sm">
          Consultez les skins enregistrés par personnage et retrouvez les actions sur les
          garde-robes.
        </p>
      </header>
      <nav
        className="bg-muted flex w-fit flex-wrap gap-1 rounded-lg p-1"
        aria-label="Gestion des skins"
      >
        <Link
          href={skinHref({ player: journal ? playerId : undefined })}
          aria-current={!journal ? "page" : undefined}
          className={cn(
            buttonVariants({ variant: "ghost", size: "sm" }),
            !journal && "bg-background shadow-xs"
          )}
        >
          <TShirt />
          Garde-robes
        </Link>
        <Link
          href={skinHref({ journal: true })}
          aria-current={journal ? "page" : undefined}
          className={cn(
            buttonVariants({ variant: "ghost", size: "sm" }),
            journal && "bg-background shadow-xs"
          )}
        >
          <ClockCounterClockwise />
          Journal
        </Link>
      </nav>
      {journal ? (
        <WardrobeJournal
          q={q}
          action={Object.hasOwn(actionLabels, action) ? action : ""}
          playerId={playerId}
          requestedPage={requestedPage}
        />
      ) : (
        <WardrobeDirectory
          q={q}
          playerId={playerId}
          requestedPage={requestedPage}
          canManage={staff.role === Role.ADMIN}
        />
      )}
    </div>
  );
}

function PlayerSearch({ q }: { q: string }) {
  return (
    <div className="relative min-w-0 flex-1">
      <MagnifyingGlass className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
      <Input
        key={q}
        name="q"
        type="search"
        maxLength={80}
        defaultValue={q}
        aria-label="Pseudo Minecraft, Discord ou personnage"
        placeholder="Pseudo, Discord ou personnage"
        className="pl-8"
      />
    </div>
  );
}

async function WardrobeDirectory({
  q,
  playerId,
  requestedPage,
  canManage,
}: {
  q: string;
  playerId: string;
  requestedPage: number;
  canManage: boolean;
}) {
  const pageSize = 12;
  const { players, page, totalPages, totalCount } = await listStaffWardrobes(
    q,
    requestedPage,
    pageSize
  );
  const selectedId = playerId || players[0]?.id;
  const selected = selectedId ? await getStaffWardrobe(selectedId) : null;
  const playerName = selected && (selected.minecraftUsername ?? selected.discordDisplayName);

  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(18rem,22rem)_minmax(0,1fr)]">
      <Card size="sm" className={cn("gap-0 p-0", playerId && "hidden xl:flex")}>
        <div className="space-y-3 border-b p-4">
          <h2 className="font-heading text-base font-semibold">Joueurs</h2>
          <Form action={path} className="flex flex-wrap gap-2">
            <PlayerSearch q={q} />
            <Button type="submit" variant="outline" size="icon" aria-label="Rechercher">
              <MagnifyingGlass />
            </Button>
          </Form>
        </div>
        {players.length ? (
          <>
            <ul className="space-y-1 p-2">
              {players.map((player) => {
                const name = player.minecraftUsername ?? player.discordDisplayName;
                const active = player.id === selected?.id;
                return (
                  <li key={player.id}>
                    <Link
                      href={skinHref({ player: player.id, q, page })}
                      aria-current={active ? "true" : undefined}
                      className={cn(
                        "hover:bg-muted focus-visible:ring-ring flex items-center gap-2.5 rounded-md p-2 outline-none focus-visible:ring-2",
                        active && "xl:bg-muted"
                      )}
                    >
                      <SkinHead username={player.minecraftUsername ?? undefined} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium" title={name}>
                          {name}
                        </p>
                        <p className="text-muted-foreground truncate text-xs">
                          {player.characterSheets[0]?.name ??
                            (player.minecraftUsername
                              ? player.discordDisplayName
                              : "Compte Discord")}
                        </p>
                      </div>
                      {player.wardrobeSuspended && <Badge variant="destructive">Suspendue</Badge>}
                      <CaretRight className="text-muted-foreground size-3.5 shrink-0" />
                    </Link>
                  </li>
                );
              })}
            </ul>
            {totalPages > 1 && (
              <TablePagination
                currentPage={page}
                totalPages={totalPages}
                totalCount={totalCount}
                pageSize={pageSize}
                showPageSizeSelector={false}
              />
            )}
          </>
        ) : (
          <div className="text-muted-foreground flex flex-col items-start gap-2 p-4 text-sm">
            <p>{q ? "Aucun joueur trouvé." : "Aucune garde-robe enregistrée."}</p>
            {q && (
              <Link href={path} className="text-primary underline underline-offset-4">
                Effacer la recherche
              </Link>
            )}
          </div>
        )}
      </Card>

      <div className={cn("min-w-0 space-y-3", !playerId && "hidden xl:block")}>
        {playerId && (
          <Link
            href={skinHref({ q, page })}
            className={cn(buttonVariants({ variant: "outline", size: "sm" }), "xl:hidden")}
          >
            <ArrowLeft />
            Joueurs
          </Link>
        )}
        {selected && playerName ? (
          <Card className="gap-4">
            <header className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
              <div className="flex min-w-0 items-center gap-3">
                <SkinHead size="lg" username={selected.minecraftUsername ?? undefined} />
                <div className="min-w-0">
                  <h2 className="font-heading text-lg font-semibold break-words">{playerName}</h2>
                  {selected.discordDisplayName !== playerName && (
                    <p className="text-muted-foreground text-xs break-words">
                      {selected.discordDisplayName}
                    </p>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link
                  href={skinHref({ journal: true, player: selected.id })}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  <ClockCounterClockwise />
                  Journal du joueur
                </Link>
                {selected.registrationStatus !== RegistrationStatus.REJECTED && (
                  <Link
                    href={`/staff/atlas/${selected.id}`}
                    className={buttonVariants({ variant: "ghost", size: "sm" })}
                  >
                    Fiche Atlas
                    <ArrowUpRight />
                  </Link>
                )}
              </div>
            </header>
            <StaffWardrobePanel
              playerId={selected.id}
              playerName={playerName}
              suspended={selected.wardrobeSuspended}
              canManage={canManage}
              sheets={selected.characterSheets}
            />
          </Card>
        ) : playerId ? (
          <Card size="sm">Ce joueur est introuvable.</Card>
        ) : null}
      </div>
    </div>
  );
}

async function WardrobeJournal({
  q,
  action,
  playerId,
  requestedPage,
}: {
  q: string;
  action: string;
  playerId: string;
  requestedPage: number;
}) {
  const pageSize = 25;
  const { events, player, page, totalPages, totalCount } = await listStaffWardrobeEvents({
    q,
    action,
    playerId,
    requestedPage,
    pageSize,
  });

  return (
    <Card className="gap-0 p-0">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-4 sm:px-5">
        <div>
          <h2 className="font-heading text-base font-semibold">
            {player
              ? `Journal de ${player.minecraftUsername ?? player.discordDisplayName}`
              : "Journal des garde-robes"}
          </h2>
          {playerId && (
            <Link
              href={skinHref({ journal: true })}
              className="text-primary text-xs underline underline-offset-4"
            >
              Voir tous les joueurs
            </Link>
          )}
        </div>
        <Form action={path} className="flex w-full flex-wrap gap-2 sm:w-auto">
          <input type="hidden" name="view" value="journal" />
          {playerId ? (
            <input type="hidden" name="player" value={playerId} />
          ) : (
            <PlayerSearch q={q} />
          )}
          <select
            key={action}
            name="action"
            defaultValue={action}
            aria-label="Type d’action"
            className="border-input bg-background focus-visible:ring-ring h-8 rounded-md border px-2.5 text-sm outline-none focus-visible:ring-2"
          >
            <option value="">Toutes les actions</option>
            {Object.entries(actionLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <Button type="submit" variant="outline">
            Filtrer
          </Button>
          {(q || action) && (
            <Link
              href={skinHref({ journal: true, player: playerId })}
              className={buttonVariants({ variant: "ghost" })}
            >
              Effacer
            </Link>
          )}
        </Form>
      </header>
      {events.length ? (
        <>
          <div
            aria-hidden
            className="bg-muted/40 text-muted-foreground hidden grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,1fr)_auto] gap-4 border-b px-5 py-2.5 text-xs font-medium lg:grid"
          >
            <span>Joueur</span>
            <span>Action</span>
            <span>Origine</span>
            <span className="w-32 text-right">Date</span>
          </div>
          <ul className="divide-y">
            {events.map((event) => (
              <li
                key={event.id}
                className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-2 px-4 py-3 sm:px-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,1fr)_8rem] lg:items-start"
              >
                <div className="min-w-0">
                  <Link
                    href={skinHref({ player: event.user.id })}
                    className="hover:text-primary font-medium break-words underline-offset-4 hover:underline"
                  >
                    {event.user.minecraftUsername ?? event.user.discordDisplayName}
                  </Link>
                  {event.character && (
                    <p className="text-muted-foreground text-xs break-words">{event.character}</p>
                  )}
                </div>
                <div className="min-w-0 space-y-0.5">
                  <Badge
                    variant={
                      event.action === "suspend" || event.action === "delete"
                        ? "destructive"
                        : "secondary"
                    }
                  >
                    {Object.hasOwn(actionLabels, event.action)
                      ? actionLabels[event.action]
                      : event.action}
                  </Badge>
                  {event.name && <p className="text-sm break-words">{event.name}</p>}
                </div>
                <div className="text-muted-foreground min-w-0 text-right text-xs break-words lg:text-left lg:text-sm">
                  <span>
                    {Object.hasOwn(sourceLabels, event.source)
                      ? sourceLabels[event.source]
                      : event.source}
                  </span>
                  {event.actor && <p className="text-xs">{event.actor}</p>}
                </div>
                <time
                  dateTime={event.createdAt.toISOString()}
                  className="text-muted-foreground col-start-2 row-start-1 text-right text-xs tabular-nums lg:col-auto lg:row-auto"
                >
                  {formatDate(event.createdAt, { style: "compact", withYear: true })}
                </time>
              </li>
            ))}
          </ul>
          <TablePagination
            currentPage={page}
            totalPages={totalPages}
            totalCount={totalCount}
            pageSize={pageSize}
            showPageSizeSelector={false}
          />
        </>
      ) : (
        <div className="text-muted-foreground flex flex-col items-center gap-2 px-4 py-10 text-center text-sm">
          <ClockCounterClockwise className="size-6" aria-hidden />
          <p>
            {playerId && !player
              ? "Ce joueur est introuvable."
              : "Aucune action enregistrée pour cette sélection."}
          </p>
        </div>
      )}
    </Card>
  );
}
