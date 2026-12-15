import "server-only";
import fs from "node:fs/promises";
import path from "node:path";

import { prisma } from "@/lib/prisma";
import { SKILL_DEFINITIONS } from "@/lib/character-sheet";
import { ConversationType, MessageAuthorType, Role, TicketStatus } from "@/lib/generated/prisma/enums";
import {
  characterSheetStatusLabels,
  characterStatusLabels,
  registrationStatusLabels,
  rpTrackingStaffRoles,
  sanctionSourceLabels,
  sanctionTypeLabels,
  staffAtlasItem,
  staffSanctionsItem,
  ticketStatusLabels,
} from "@/lib/navigation";
import { canAccessTicket, ticketAccessWhere } from "@/lib/ticket-access";
import { countWords } from "@/lib/text-stats";

// Outils MCP exposés au staff. Lecture seule : aucune écriture en base.
// Chaque outil applique les mêmes droits par rôle que les pages du site.

type ToolArgs = Record<string, unknown>;

export interface McpUser {
  id: string;
  role: Role;
}

export interface McpTool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  run: (args: ToolArgs, user: McpUser) => Promise<string>;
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

// --- helpers communs -------------------------------------------------------

const MAX_MESSAGES = 40;
const MAX_MESSAGE_CHARS = 1500;

function requireRoles(user: McpUser, roles: Role[]) {
  if (!roles.includes(user.role)) throw new ToolInputError("Ton rôle n'a pas accès à cette donnée.");
}

const formatDate = (date: Date) =>
  date.toLocaleString("fr-FR", { timeZone: "Europe/Paris", dateStyle: "short", timeStyle: "short" });

const messageSelect = {
  authorType: true,
  body: true,
  imageUrl: true,
  linkLabel: true,
  createdAt: true,
  author: { select: { minecraftUsername: true, discordDisplayName: true, discordUsername: true } },
} as const;

type MessageRow = {
  authorType: MessageAuthorType;
  body: string | null;
  imageUrl: string | null;
  linkLabel: string | null;
  createdAt: Date;
  author: { minecraftUsername: string | null; discordDisplayName: string; discordUsername: string } | null;
};

// Derniers messages d'une conversation, du plus ancien au plus récent.
async function readConversation(conversationId: string) {
  const rows: MessageRow[] = await prisma.conversationMessage.findMany({
    where: { conversationId, deletedAt: null },
    orderBy: { createdAt: "desc" },
    take: MAX_MESSAGES,
    select: messageSelect,
  });
  if (!rows.length) return "(aucun message)";

  const lines = rows.reverse().map((m) => {
    const who =
      m.authorType === MessageAuthorType.SYSTEM
        ? "Système"
        : `${m.author ? playerName(m.author) : "Inconnu"} (${m.authorType === MessageAuthorType.STAFF ? "staff" : "joueur"})`;
    let text = m.body ? htmlToText(m.body) : "";
    if (text.length > MAX_MESSAGE_CHARS) text = `${text.slice(0, MAX_MESSAGE_CHARS)}…`;
    if (m.imageUrl) text += " [image]";
    if (m.linkLabel) text += ` [lien : ${m.linkLabel}]`;
    return `[${formatDate(m.createdAt)}] ${who} : ${text.trim()}`;
  });
  const note = rows.length === MAX_MESSAGES ? `(${MAX_MESSAGES} derniers messages)\n` : "";
  return note + lines.join("\n");
}

// --- tickets ---------------------------------------------------------------

async function listTickets(args: ToolArgs, user: McpUser) {
  const statut = typeof args.statut === "string" ? args.statut : "ouverts";
  const playerId = typeof args.id_joueur === "string" ? args.id_joueur.trim() : "";

  const tickets = await prisma.ticket.findMany({
    where: {
      AND: [
        ticketAccessWhere(user),
        statut === "archives"
          ? { status: TicketStatus.ARCHIVED }
          : statut === "tous"
            ? {}
            : { status: { not: TicketStatus.ARCHIVED } },
        playerId ? { playerId } : {},
      ],
    },
    orderBy: { lastMessageAt: "desc" },
    take: 25,
    include: {
      player: { select: { minecraftUsername: true, discordDisplayName: true, discordUsername: true } },
    },
  });

  if (!tickets.length) return "Aucun ticket trouvé (ou aucun accessible avec ton rôle).";

  return tickets
    .map(
      (t) =>
        `- « ${t.subject} » (id ticket : ${t.id}) — ${playerName(t.player)} — ${t.categoryName}${t.subcategoryName ? ` / ${t.subcategoryName}` : ""} — ${ticketStatusLabels[t.status]}${t.suspendedAt ? " (suspendu)" : ""} — dernier message ${formatDate(t.lastMessageAt)}`
    )
    .join("\n");
}

async function readTicket(args: ToolArgs, user: McpUser) {
  const id = requireString(args, "id_ticket");
  if (!(await canAccessTicket(user, id))) {
    return `Ticket « ${id} » introuvable ou non accessible avec ton rôle.`;
  }
  const ticket = await prisma.ticket.findUniqueOrThrow({
    where: { id },
    include: {
      player: { select: { minecraftUsername: true, discordDisplayName: true, discordUsername: true } },
    },
  });

  return [
    `# Ticket : ${ticket.subject}`,
    `Joueur : ${playerName(ticket.player)} · Catégorie : ${ticket.categoryName}${ticket.subcategoryName ? ` / ${ticket.subcategoryName}` : ""}`,
    `Statut : ${ticketStatusLabels[ticket.status]}${ticket.suspendedAt ? " (suspendu)" : ""} · Ouvert le ${formatDate(ticket.createdAt)}`,
    `\n## Messages\n${await readConversation(ticket.conversationId)}`,
  ].join("\n");
}

// --- sanctions et notes staff ----------------------------------------------

async function playerSanctions(args: ToolArgs, user: McpUser) {
  requireRoles(user, staffSanctionsItem.roles);
  const id = requireString(args, "id_joueur");
  const sanctions = await prisma.sanction.findMany({
    where: { userId: id },
    orderBy: { createdAt: "desc" },
  });
  if (!sanctions.length) return "Aucune sanction pour ce joueur.";

  const now = new Date();
  return sanctions
    .map((s) => {
      const state = s.revokedAt
        ? `révoquée le ${formatDate(s.revokedAt)}${s.revokedByName ? ` par ${s.revokedByName}` : ""}`
        : s.expiresAt && s.expiresAt <= now
          ? `expirée le ${formatDate(s.expiresAt)}`
          : s.expiresAt
            ? `active jusqu'au ${formatDate(s.expiresAt)}`
            : "active";
      return `- ${sanctionTypeLabels[s.type]} du ${formatDate(s.createdAt)} (${sanctionSourceLabels[s.source]}${s.issuedByName ? `, par ${s.issuedByName}` : ""}) — ${state}\n  Motif : ${s.reason}`;
    })
    .join("\n");
}

async function playerStaffNotes(args: ToolArgs, user: McpUser) {
  requireRoles(user, staffAtlasItem.roles);
  const id = requireString(args, "id_joueur");
  const notes = await prisma.staffNote.findMany({
    where: { playerId: id },
    orderBy: { createdAt: "desc" },
    take: 50,
    include: {
      author: { select: { minecraftUsername: true, discordDisplayName: true, discordUsername: true } },
    },
  });
  if (!notes.length) return "Aucune note staff pour ce joueur.";

  return notes
    .map(
      (n) =>
        `- [${formatDate(n.createdAt)}] ${n.author ? playerName(n.author) : "Auteur supprimé"} : ${n.body}`
    )
    .join("\n");
}

// --- suivi RP --------------------------------------------------------------

async function playerRpTracking(args: ToolArgs, user: McpUser) {
  requireRoles(user, rpTrackingStaffRoles);
  const id = requireString(args, "id_joueur");

  const [individual, groups] = await Promise.all([
    prisma.conversationMember.findFirst({
      where: {
        userId: id,
        conversation: { type: ConversationType.RP_TRACKING, rpTrackingGroup: null },
      },
      orderBy: { joinedAt: "asc" },
      select: { conversationId: true },
    }),
    prisma.rpTrackingGroupMember.findMany({
      where: { userId: id },
      select: { group: { select: { id: true, name: true } } },
    }),
  ]);

  const groupLines = groups.length
    ? groups.map((g) => `- ${g.group.name} (id groupe : ${g.group.id})`).join("\n")
    : "Aucun groupe.";

  return [
    `## Suivi RP individuel\n${individual ? await readConversation(individual.conversationId) : "Pas de suivi RP individuel."}`,
    `\n## Groupes de suivi RP\n${groupLines}`,
  ].join("\n");
}

async function groupRpTracking(args: ToolArgs, user: McpUser) {
  requireRoles(user, rpTrackingStaffRoles);
  const id = requireString(args, "id_groupe");
  const group = await prisma.rpTrackingGroup.findUnique({
    where: { id },
    include: {
      members: {
        include: {
          user: { select: { minecraftUsername: true, discordDisplayName: true, discordUsername: true } },
          characterSheet: { select: { name: true } },
        },
      },
    },
  });
  if (!group) return `Aucun groupe de suivi RP avec l'id « ${id} ».`;

  const members = group.members
    .map((m) => `- ${playerName(m.user)}${m.characterSheet ? ` (${m.characterSheet.name})` : ""}`)
    .join("\n");

  return [
    `# Groupe de suivi RP : ${group.name}`,
    group.description ? htmlToText(group.description) : null,
    `\n## Membres\n${members || "Aucun membre."}`,
    `\n## Messages\n${await readConversation(group.conversationId)}`,
  ]
    .filter(Boolean)
    .join("\n");
}

// --- classement_narrations -------------------------------------------------

// Classe les narrations RP (« Écriture de trame ») par nombre de mots.
// Même comptage que la page staff (countWords). Individuelle : regroupée par personnage
// (par joueur si le chapitre n'a pas de personnage). Groupe : regroupée par groupe.
async function rankNarrations(args: ToolArgs, user: McpUser) {
  requireRoles(user, rpTrackingStaffRoles);

  const rawType = typeof args.type === "string" ? args.type : "toutes";
  if (!["individuelles", "groupes", "toutes"].includes(rawType)) {
    throw new ToolInputError("Paramètre « type » invalide : individuelles, groupes ou toutes.");
  }
  const rawLimit = typeof args.limite === "number" ? args.limite : Number(args.limite ?? 10);
  const limit = Number.isFinite(rawLimit) ? Math.min(50, Math.max(1, Math.floor(rawLimit))) : 10;

  type Row = { label: string; chapters: number; words: number; lastUpdatedAt: Date };
  const sections: string[] = [];

  const formatRows = (rows: Row[]) =>
    rows
      .sort((a, b) => b.words - a.words)
      .slice(0, limit)
      .map(
        (r, i) =>
          `${i + 1}. ${r.label} — ${r.words.toLocaleString("fr-FR")} mots, ${r.chapters} chapitre${r.chapters > 1 ? "s" : ""} (maj ${formatDate(r.lastUpdatedAt)})`
      )
      .join("\n") || "Aucune narration.";

  if (rawType !== "groupes") {
    const chapters = await prisma.chapter.findMany({
      select: {
        playerId: true,
        characterSheetId: true,
        content: true,
        updatedAt: true,
        player: { select: { id: true, minecraftUsername: true, discordDisplayName: true, discordUsername: true } },
        characterSheet: { select: { id: true, name: true } },
      },
    });
    const rows = new Map<string, Row>();
    for (const c of chapters) {
      const key = c.characterSheetId ?? `joueur:${c.playerId}`;
      const row = rows.get(key) ?? {
        label: `${playerName(c.player)}${c.characterSheet ? ` (${c.characterSheet.name}, id personnage : ${c.characterSheet.id})` : ""} — id joueur : ${c.player.id}`,
        chapters: 0,
        words: 0,
        lastUpdatedAt: c.updatedAt,
      };
      row.chapters += 1;
      row.words += countWords(c.content);
      if (c.updatedAt > row.lastUpdatedAt) row.lastUpdatedAt = c.updatedAt;
      rows.set(key, row);
    }
    sections.push(`## Narrations individuelles (${rows.size})\n${formatRows([...rows.values()])}`);
  }

  if (rawType !== "individuelles") {
    const chapters = await prisma.rpTrackingGroupChapter.findMany({
      select: { groupId: true, content: true, updatedAt: true, group: { select: { id: true, name: true } } },
    });
    const rows = new Map<string, Row>();
    for (const c of chapters) {
      const row = rows.get(c.groupId) ?? {
        label: `${c.group.name} (id groupe : ${c.group.id})`,
        chapters: 0,
        words: 0,
        lastUpdatedAt: c.updatedAt,
      };
      row.chapters += 1;
      row.words += countWords(c.content);
      if (c.updatedAt > row.lastUpdatedAt) row.lastUpdatedAt = c.updatedAt;
      rows.set(c.groupId, row);
    }
    sections.push(`## Narrations de groupe (${rows.size})\n${formatRows([...rows.values()])}`);
  }

  return [`# Classement des narrations RP (top ${limit}, par nombre de mots)`, ...sections].join("\n\n");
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
  {
    name: "lister_tickets",
    description:
      "Liste les tickets visibles avec ton rôle (25 max, du plus récent au plus ancien). Filtre par statut et par joueur (id via rechercher_joueur).",
    inputSchema: {
      type: "object",
      properties: {
        statut: {
          type: "string",
          enum: ["ouverts", "archives", "tous"],
          description: "Par défaut : ouverts",
        },
        id_joueur: { type: "string", description: "Optionnel : id du joueur" },
      },
    },
    run: listTickets,
  },
  {
    name: "lire_ticket",
    description: "Contenu d'un ticket : infos et 40 derniers messages. Respecte les droits de ton rôle.",
    inputSchema: {
      type: "object",
      properties: { id_ticket: { type: "string", description: "Id du ticket (via lister_tickets)" } },
      required: ["id_ticket"],
    },
    run: readTicket,
  },
  {
    name: "sanctions_joueur",
    description: "Historique des sanctions d'un joueur : type, motif, auteur, active, expirée ou révoquée.",
    inputSchema: {
      type: "object",
      properties: { id_joueur: { type: "string", description: "Id du joueur (via rechercher_joueur)" } },
      required: ["id_joueur"],
    },
    run: playerSanctions,
  },
  {
    name: "notes_staff_joueur",
    description: "Notes internes du staff sur un joueur (Atlas des joueurs).",
    inputSchema: {
      type: "object",
      properties: { id_joueur: { type: "string", description: "Id du joueur (via rechercher_joueur)" } },
      required: ["id_joueur"],
    },
    run: playerStaffNotes,
  },
  {
    name: "suivi_rp_joueur",
    description:
      "Suivi RP individuel d'un joueur (40 derniers messages) et liste de ses groupes de suivi RP.",
    inputSchema: {
      type: "object",
      properties: { id_joueur: { type: "string", description: "Id du joueur (via rechercher_joueur)" } },
      required: ["id_joueur"],
    },
    run: playerRpTracking,
  },
  {
    name: "suivi_rp_groupe",
    description: "Groupe de suivi RP : description, membres et 40 derniers messages.",
    inputSchema: {
      type: "object",
      properties: { id_groupe: { type: "string", description: "Id du groupe (via suivi_rp_joueur)" } },
      required: ["id_groupe"],
    },
    run: groupRpTracking,
  },
  {
    name: "classement_narrations",
    description:
      "Classement des narrations RP (onglet « Écriture de trame ») par nombre de mots : individuelles (par personnage) et de groupe. Même comptage que la page staff.",
    inputSchema: {
      type: "object",
      properties: {
        type: {
          type: "string",
          enum: ["individuelles", "groupes", "toutes"],
          description: "Par défaut : toutes",
        },
        limite: { type: "number", description: "Nombre de lignes par classement (1 à 50, défaut 10)" },
      },
    },
    run: rankNarrations,
  },
];
