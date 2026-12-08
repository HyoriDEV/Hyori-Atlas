import "server-only";
import fs from "node:fs/promises";
import path from "node:path";

import { prisma } from "@/lib/prisma";
import { SKILL_DEFINITIONS } from "@/lib/character-sheet";
import {
  characterSheetStatusLabels,
  characterStatusLabels,
  registrationStatusLabels,
} from "@/lib/navigation";

// Outils MCP exposés au staff. Lecture seule : aucune écriture en base.

type ToolArgs = Record<string, unknown>;

export interface McpTool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  run: (args: ToolArgs) => Promise<string>;
}

export class ToolInputError extends Error {}

function requireString(args: ToolArgs, key: string) {
  const value = args[key];
  if (typeof value !== "string" || !value.trim()) {
    throw new ToolInputError(`Paramètre « ${key} » manquant`);
  }
  return value.trim().slice(0, 100);
}

function htmlToText(html: string) {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|li|h[1-6])>/gi, "\n")
    .replace(/<li[^>]*>/gi, "- ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const playerName = (p: {
  minecraftUsername: string | null;
  discordDisplayName: string;
  discordUsername: string;
}) => p.minecraftUsername ?? p.discordDisplayName ?? p.discordUsername;

// --- rechercher_joueur -----------------------------------------------------

async function searchPlayers(args: ToolArgs) {
  const query = requireString(args, "recherche");
  const contains = { contains: query, mode: "insensitive" as const };

  const players = await prisma.user.findMany({
    where: {
      OR: [
        { minecraftUsername: contains },
        { discordUsername: contains },
        { discordDisplayName: contains },
        { characterSheets: { some: { OR: [{ name: contains }, { nickname: contains }] } } },
      ],
    },
    take: 10,
    orderBy: { updatedAt: "desc" },
    include: {
      characterSheets: {
        select: { id: true, name: true, nickname: true, status: true, reviewStatus: true },
        orderBy: { createdAt: "desc" },
      },
    },
  });

  if (!players.length) return `Aucun joueur trouvé pour « ${query} ».`;

  return players
    .map((p) => {
      const characters = p.characterSheets.length
        ? p.characterSheets
            .map(
              (c) =>
                `  - ${c.name}${c.nickname ? ` « ${c.nickname} »` : ""} (id personnage : ${c.id}, ${characterStatusLabels[c.status]}, fiche ${characterSheetStatusLabels[c.reviewStatus].toLowerCase()})`
            )
            .join("\n")
        : "  - aucun personnage";
      return `- ${playerName(p)} (Discord : ${p.discordUsername}, id joueur : ${p.id}, ${registrationStatusLabels[p.registrationStatus]})\n${characters}`;
    })
    .join("\n");
}

// --- fiche_personnage ------------------------------------------------------

const sheetInclude = {
  player: true,
  primaryClass: true,
  primaryRole: true,
  secondaryClass: true,
  secondaryRole: true,
  overrideClass: true,
  overrideRole: true,
} as const;

async function getCharacterSheet(args: ToolArgs) {
  const id = requireString(args, "id_personnage");
  const sheet = await prisma.characterSheet.findUnique({ where: { id }, include: sheetInclude });
  if (!sheet) {
    return `Aucun personnage avec l'id « ${id} ». Utilise d'abord rechercher_joueur pour trouver l'id.`;
  }

  const skills = SKILL_DEFINITIONS.map(
    (s) => `- ${s.label} : ${sheet[s.field]}/5 (1 = ${s.lowLabel}, 5 = ${s.highLabel})`
  ).join("\n");

  const classLine = (cls?: { name: string } | null, role?: { name: string } | null) =>
    cls ? `${cls.name}${role ? ` — ${role.name}` : ""}` : "non renseignée";

  return [
    `# ${sheet.name}${sheet.nickname ? ` « ${sheet.nickname} »` : ""}`,
    `Joueur : ${playerName(sheet.player)} (Discord : ${sheet.player.discordUsername})`,
    `Statut personnage : ${characterStatusLabels[sheet.status]} · Fiche : ${characterSheetStatusLabels[sheet.reviewStatus]}`,
    `Âge : ${sheet.age} ans · Genre : ${sheet.gender} · Taille : ${sheet.heightMeters} m · Situation : ${sheet.civilStatus}`,
    `Classe principale : ${classLine(sheet.primaryClass, sheet.primaryRole)}`,
    `Classe secondaire : ${classLine(sheet.secondaryClass, sheet.secondaryRole)}`,
    sheet.overrideClass
      ? `Classe imposée par le staff : ${classLine(sheet.overrideClass, sheet.overrideRole)}`
      : null,
    `\n## Compétences (1 à 5)\n${skills}`,
    `\n## Description\n${sheet.description}`,
    `\n## Histoire\n${sheet.background}`,
    sheet.additionalComments ? `\n## Commentaires du joueur\n${sheet.additionalComments}` : null,
  ]
    .filter(Boolean)
    .join("\n");
}

// --- reglement -------------------------------------------------------------

async function getRules() {
  const sections = await prisma.ruleSection.findMany({
    orderBy: [{ isPreface: "desc" }, { order: "asc" }],
    include: {
      articles: {
        orderBy: { order: "asc" },
        include: { rules: { orderBy: { order: "asc" } } },
      },
    },
  });
  if (!sections.length) return "Règlement vide.";

  return sections
    .map((section) => {
      const articles = section.articles
        .map((a) => `### ${a.title}\n${a.rules.map((r) => htmlToText(r.content)).join("\n")}`)
        .join("\n\n");
      return `## ${section.title}\n${articles}`;
    })
    .join("\n\n");
}

// --- guide_entretien -------------------------------------------------------

const GUIDE_FILES = ["WIG Nouveau Joueur.md", "WIG Ancien Joueur.md"];

async function getInterviewGuides() {
  const parts: string[] = [];
  for (const fileName of GUIDE_FILES) {
    try {
      const content = await fs.readFile(path.join(process.cwd(), "docs", fileName), "utf-8");
      parts.push(`# ${fileName.replace(/\.md$/, "")}\n\n${content}`);
    } catch {
      // Fichier absent de l'image : ignoré.
    }
  }
  return parts.length ? parts.join("\n\n---\n\n") : "Guides d'entretien indisponibles.";
}

// --- registre --------------------------------------------------------------

export const mcpTools: McpTool[] = [
  {
    name: "rechercher_joueur",
    description:
      "Cherche des joueurs Hyori par pseudo Minecraft, pseudo Discord ou nom de personnage. Renvoie les ids joueur et personnage, à utiliser ensuite avec fiche_personnage.",
    inputSchema: {
      type: "object",
      properties: {
        recherche: { type: "string", description: "Pseudo ou nom de personnage (partiel accepté)" },
      },
      required: ["recherche"],
    },
    run: searchPlayers,
  },
  {
    name: "fiche_personnage",
    description:
      "Fiche personnage complète : identité, classes, compétences (1 à 5), description, histoire. Utile pour résumer une fiche ou juger si une action RP est cohérente avec le personnage.",
    inputSchema: {
      type: "object",
      properties: {
        id_personnage: { type: "string", description: "Id du personnage (via rechercher_joueur)" },
      },
      required: ["id_personnage"],
    },
    run: getCharacterSheet,
  },
  {
    name: "reglement",
    description: "Règlement complet du serveur Hyori, à jour.",
    inputSchema: { type: "object", properties: {} },
    run: getRules,
  },
  {
    name: "guide_entretien",
    description: "Guides d'entretien whitelist (nouveaux et anciens joueurs).",
    inputSchema: { type: "object", properties: {} },
    run: getInterviewGuides,
  },
];
