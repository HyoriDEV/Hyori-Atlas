import type { Metadata } from "next";

import { requireRole } from "@/lib/dal";
import { staffMcpItem } from "@/lib/navigation";
import { getMcpUrl } from "@/lib/mcp/token";
import { mcpTools } from "@/lib/mcp/tools";
import { Card } from "@/components/ui/card";
import { CopyButton } from "@/components/player/copy-button";

export const metadata: Metadata = {
  title: "Connecteur IA",
};

export default async function StaffMcpPage() {
  const user = await requireRole(staffMcpItem.roles);
  const url = getMcpUrl(user.id);

  return (
    <div className="flex max-w-3xl min-w-0 flex-col gap-6">
      <h1 className="font-heading text-2xl font-semibold">Connecteur IA</h1>

      <Card className="flex flex-col gap-3 p-6 text-sm">
        <p>
          Branche l&apos;Atlas sur ton propre Claude ou ChatGPT. L&apos;IA pourra lire les fiches
          personnage, les tickets, les sanctions, les notes staff, le suivi RP, le règlement et les
          guides d&apos;entretien, avec les mêmes droits que ton rôle sur le site. Lecture seule :
          elle ne peut rien modifier.
        </p>
        <div className="flex items-center gap-2">
          <code className="bg-muted min-w-0 flex-1 truncate rounded px-2 py-1.5 text-xs">{url}</code>
          <CopyButton value={url} />
        </div>
        <p className="text-destructive">
          Cette URL est personnelle et vaut mot de passe : ne la partage à personne.
        </p>
      </Card>

      <Card className="flex flex-col gap-3 p-6 text-sm">
        <h2 className="font-semibold">Claude</h2>
        <ol className="list-decimal space-y-1 pl-5">
          <li>Paramètres → Connecteurs → Ajouter un connecteur personnalisé.</li>
          <li>Nom : Hyori Atlas. URL : celle ci-dessus. Laisser les options OAuth vides.</li>
          <li>Dans une conversation, activer le connecteur via le menu des outils.</li>
        </ol>
        <h2 className="mt-2 font-semibold">ChatGPT</h2>
        <ol className="list-decimal space-y-1 pl-5">
          <li>Paramètres → Applications et connecteurs → activer le mode développeur.</li>
          <li>Créer un connecteur avec l&apos;URL ci-dessus, sans authentification.</li>
        </ol>
        <p className="text-muted-foreground">
          Exemples : « Résume la fiche de Renzō », « Il veut crocheter une serrure, c&apos;est
          cohérent avec sa fiche ? », « Résume les tickets ouverts », « Ce joueur a déjà été
          sanctionné ? ». L&apos;IA peut se tromper : vérifie avant de trancher.
        </p>
      </Card>

      <Card className="flex flex-col gap-2 p-6 text-sm">
        <h2 className="font-semibold">Outils disponibles</h2>
        <ul className="list-disc space-y-1 pl-5">
          {mcpTools.map((tool) => (
            <li key={tool.name}>
              <code>{tool.name}</code> — {tool.description}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
