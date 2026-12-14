import { requireRole } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { moderateWardrobe } from "@/lib/actions/wardrobe-actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { WardrobeHead } from "@/components/wardrobe-head";

export const metadata = { title: "Administration des skins" };
const labels: Record<string, string> = {
  upload: "Import",
  apply: "Sélection",
  reset: "Retour au skin officiel",
  rename: "Renommage",
  delete: "Suppression",
  suspend: "Suspension",
  resume: "Réactivation",
};

export default async function StaffWardrobe({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  await requireRole(["ADMIN"]);
  const raw = (await searchParams).q;
  const q = typeof raw === "string" ? raw.trim().slice(0, 40) : "";
  const players = await prisma.user.findMany({
    where: q
      ? { minecraftUsername: { contains: q, mode: "insensitive" } }
      : {
          OR: [
            { wardrobeSuspended: true },
            { wardrobeEvents: { some: { action: { not: "reserve" } } } },
          ],
        },
    orderBy: [{ wardrobeSuspended: "desc" }, { minecraftUsername: "asc" }],
    take: 50,
    select: {
      id: true,
      minecraftUsername: true,
      wardrobeSuspended: true,
      wardrobeEvents: {
        where: { action: { not: "reserve" } },
        orderBy: { createdAt: "desc" },
        take: 30,
      },
    },
  });
  const sheets = await prisma.characterSheet.findMany({
    where: { playerId: { in: players.map((p) => p.id) }, wardrobeSkins: { some: {} } },
    select: {
      playerId: true,
      id: true,
      name: true,
      status: true,
      wardrobeSkins: { select: { name: true, url: true, id: true, active: true } },
    },
  });
  return (
    <div className="space-y-5">
      <a href="/staff/settings" className="text-muted-foreground text-sm">
        ← Paramètres
      </a>
      <h1 className="font-heading text-2xl font-semibold">Administration des skins</h1>
      <p className="text-muted-foreground text-sm">
        La suspension bloque Atlas et Minecraft et restaure le skin officiel. La fermeture du module
        web laisse les permissions en jeu intactes.
      </p>
      <form className="flex gap-2">
        <Input
          name="q"
          defaultValue={q}
          aria-label="Pseudo Minecraft"
          placeholder="Rechercher un pseudo Minecraft"
        />
        <Button type="submit">Rechercher</Button>
      </form>
      {!players.length && <p>Aucun joueur trouvé.</p>}
      {players.map((p) => (
        <section key={p.id} className="bg-card space-y-4 rounded-xl border p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">
              {p.minecraftUsername ?? p.id}
              {p.wardrobeSuspended ? " · Suspendu" : ""}
            </h2>
            <form action={moderateWardrobe}>
              <input type="hidden" name="userId" value={p.id} />
              <Button
                type="submit"
                name="action"
                value={p.wardrobeSuspended ? "resume" : "suspend"}
                variant="outline"
              >
                {p.wardrobeSuspended ? "Réactiver" : "Suspendre"}
              </Button>
            </form>
          </div>
          {sheets
            .filter((s) => s.playerId === p.id)
            .map((sheet) => (
              <div key={sheet.id} className="space-y-2">
                <h3 className="text-sm">
                  {sheet.name}
                  {sheet.status === "ACTIVE" ? "" : " · Archivé"}
                </h3>
                {sheet.wardrobeSkins.map((s) => (
                  <div key={s.id} className="flex flex-wrap items-center gap-3 text-sm">
                    <WardrobeHead url={s.url} />
                    <a href={s.url} target="_blank" rel="noreferrer" className="underline">
                      {s.name}
                    </a>
                    {s.active ? " · Sélectionné" : ""}
                    <details className="ml-auto">
                      <summary className="cursor-pointer">Supprimer</summary>
                      <form action={moderateWardrobe}>
                        <input type="hidden" name="userId" value={p.id} />
                        <input type="hidden" name="id" value={s.id} />
                        <Button name="action" value="delete" variant="destructive" type="submit">
                          Confirmer la suppression
                        </Button>
                      </form>
                    </details>
                  </div>
                ))}
              </div>
            ))}
          <details>
            <summary className="cursor-pointer text-sm">
              Historique des 30 dernières actions
            </summary>
            <ul className="mt-2 space-y-1 text-xs">
              {p.wardrobeEvents.map((e) => (
                <li key={e.id}>
                  {e.createdAt.toLocaleString("fr-FR", { timeZone: "Europe/Paris" })} · {e.source} ·{" "}
                  {labels[e.action] ?? e.action} {e.name}
                </li>
              ))}
            </ul>
          </details>
        </section>
      ))}
    </div>
  );
}
