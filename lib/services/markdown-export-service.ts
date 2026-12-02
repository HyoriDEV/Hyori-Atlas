import "server-only";

import { getCharacterClassDefinition } from "@/lib/character-classes";
import { MAX_SKILL_POINTS, SKILL_DEFINITIONS } from "@/lib/character-sheet";
import { commentTargetLabels } from "@/lib/character-sheet-comments";
import { serializeConversationMessage } from "@/lib/conversation";
import type { Prisma } from "@/lib/generated/prisma/client";
import {
  CharacterSheetStatus,
  CharacterStatus,
  ConversationType,
  RegistrationStatus,
  Role,
  SanctionType,
} from "@/lib/generated/prisma/enums";
import {
  chaptersMarkdown,
  conversationMarkdown,
  exportDate,
  markdownInline,
  markdownQuote,
} from "@/lib/markdown-export";
import {
  characterSheetStatusLabels,
  characterSheetViewerRoles,
  characterStatusLabels,
  formatTicketCategoryName,
  isRegistrationStatusAtLeast,
  isTechniqueCategory,
  rpTrackingStaffRoles,
  ticketStatusLabels,
} from "@/lib/navigation";
import { prisma } from "@/lib/prisma";
import { getGlobalSettings } from "@/lib/services/settings-service";
import { ticketAccessWhere } from "@/lib/ticket-access";

export type MarkdownExportKind = "ticket" | "suivi-rp" | "suivi-groupe" | "fiche-rp";

type ExportContext = {
  viewer: { id: string; role: Role; registrationStatus: RegistrationStatus };
  isStaff: boolean;
  origin: string;
};

const playerNameSelect = { minecraftUsername: true, discordDisplayName: true } as const;
const nameSelect = { name: true } as const;
const chapterSelect = { title: true, content: true } as const;
const chapterOrder = [
  { order: "asc" },
  { createdAt: "asc" },
  { id: "asc" },
] satisfies Prisma.ChapterOrderByWithRelationInput[];
const messageQuery = {
  where: { deletedAt: null },
  orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  include: { author: { select: { ...playerNameSelect, discordAvatarUrl: true } } },
} satisfies Prisma.ConversationMessageFindManyArgs;

function playerName(player: { minecraftUsername: string | null; discordDisplayName: string }) {
  return player.minecraftUsername || player.discordDisplayName || "Joueur";
}

function document(title: string, ...sections: string[]) {
  return {
    title,
    content: [`# ${markdownInline(title)}`, ...sections.filter(Boolean)].join("\n\n") + "\n",
  };
}

function discussion(
  messages: Parameters<typeof serializeConversationMessage>[0][],
  context: ExportContext
) {
  const { viewer, isStaff } = context;
  return conversationMarkdown(
    messages.map((message) => serializeConversationMessage(message, isStaff, viewer.id)),
    context
  );
}

async function exportTicket(id: string, context: ExportContext) {
  const { isStaff, viewer } = context;
  const ticket = await prisma.ticket.findFirst({
    where: {
      AND: [
        { id },
        isStaff
          ? ticketAccessWhere(viewer)
          : { conversation: { members: { some: { userId: viewer.id } } } },
      ],
    },
    include: {
      categoryRef: { select: { slug: true, name: true } },
      player: { select: playerNameSelect },
      conversation: {
        select: {
          messages: messageQuery,
          members: {
            orderBy: [{ joinedAt: "asc" }, { id: "asc" }],
            select: { userId: true, user: { select: playerNameSelect } },
          },
        },
      },
    },
  });
  if (!ticket) return null;
  if (
    !isStaff &&
    viewer.role !== Role.PLAYER &&
    ticket.playerId !== viewer.id &&
    isTechniqueCategory(ticket.categoryRef, ticket.category)
  ) {
    return null;
  }

  const category = formatTicketCategoryName(ticket.categoryName) || "Ticket";
  const members = ticket.conversation.members.filter((member) => member.userId !== ticket.playerId);
  return document(
    `Ticket · ${ticket.subject}`,
    [
      `- Catégorie : ${markdownInline(category)}${ticket.subcategoryName ? ` / ${markdownInline(ticket.subcategoryName)}` : ""}`,
      `- Statut : ${ticketStatusLabels[ticket.status]}${ticket.suspendedAt ? ` (en suspens depuis le ${exportDate(ticket.suspendedAt)})` : ""}`,
      `- Ouvert le ${exportDate(ticket.createdAt)} par ${markdownInline(playerName(ticket.player))}`,
      members.length &&
        `- Autres participants : ${members.map(({ user }) => markdownInline(playerName(user))).join(", ")}`,
      "- Dates et heures de Paris",
    ]
      .filter(Boolean)
      .join("\n"),
    discussion(ticket.conversation.messages, context)
  );
}

async function exportPersonalTracking(
  id: string,
  characterId: string | null,
  context: ExportContext
) {
  const { isStaff, origin, viewer } = context;
  if (!isStaff && id !== viewer.id) return null;

  const player = await prisma.user.findFirst({
    where: {
      id,
      ...(isStaff && {
        registrationStatus: RegistrationStatus.WHITELISTED,
        sanctions: { none: { type: SanctionType.EXCLUSION, revokedAt: null } },
      }),
    },
    select: {
      ...playerNameSelect,
      characterSheets: {
        orderBy: { createdAt: "desc" },
        select: { id: true, name: true, status: true, reviewStatus: true },
      },
    },
  });
  if (!player) return null;

  const character = characterId
    ? player.characterSheets.find((sheet) => sheet.id === characterId)
    : (player.characterSheets.find((sheet) => sheet.status === CharacterStatus.ACTIVE) ??
      player.characterSheets[0]);
  if (characterId && !character) return null;

  const [chapters, conversation] = await Promise.all([
    isStaff || character?.reviewStatus === CharacterSheetStatus.VALIDATED
      ? prisma.chapter.findMany({
          where: { playerId: id, characterSheetId: character?.id ?? null },
          orderBy: chapterOrder,
          select: chapterSelect,
        })
      : [],
    prisma.conversation.findFirst({
      where: {
        type: ConversationType.RP_TRACKING,
        rpTrackingGroup: null,
        members: { some: { userId: id } },
      },
      select: { messages: messageQuery },
    }),
  ]);
  return document(
    `Suivi RP · ${character?.name || playerName(player)}`,
    `- Joueur : ${markdownInline(playerName(player))}\n- Dates et heures de Paris`,
    chaptersMarkdown(chapters, origin),
    discussion(conversation?.messages ?? [], context)
  );
}

async function exportGroupTracking(id: string, context: ExportContext) {
  const { isStaff, origin, viewer } = context;
  const group = await prisma.rpTrackingGroup.findFirst({
    where: { id, ...(!isStaff && { members: { some: { userId: viewer.id } } }) },
    select: {
      name: true,
      description: true,
      members: {
        orderBy: [{ joinedAt: "asc" }, { id: "asc" }],
        select: {
          characterSheet: { select: nameSelect },
          user: {
            select: {
              ...playerNameSelect,
              characterSheets: {
                where: { status: CharacterStatus.ACTIVE },
                take: 1,
                select: nameSelect,
              },
            },
          },
        },
      },
      chapters: { orderBy: chapterOrder, select: chapterSelect },
      conversation: { select: { messages: messageQuery } },
    },
  });
  if (!group) return null;

  const members = group.members.map(({ user, characterSheet }) => {
    const characterName = (characterSheet ?? user.characterSheets[0])?.name;
    return `- ${markdownInline(playerName(user))}${characterName ? ` · ${markdownInline(characterName)}` : ""}`;
  });
  return document(
    `Suivi RP de groupe · ${group.name}`,
    group.description ? markdownQuote(group.description) : "",
    "- Dates et heures de Paris",
    members.length ? ["## Participants", ...members].join("\n") : "",
    chaptersMarkdown(group.chapters, origin),
    discussion(group.conversation.messages, context)
  );
}

async function exportCharacterSheet(id: string, { isStaff, viewer }: ExportContext) {
  const sheet = await prisma.characterSheet.findFirst({
    where: {
      id,
      ...(isStaff
        ? { player: { registrationStatus: { not: RegistrationStatus.REJECTED } } }
        : { playerId: viewer.id }),
    },
    include: {
      player: { select: playerNameSelect },
      primaryClass: { select: nameSelect },
      primaryRole: { select: nameSelect },
      secondaryClass: { select: nameSelect },
      secondaryRole: { select: nameSelect },
      overrideClass: isStaff && { select: nameSelect },
      overrideRole: isStaff && { select: nameSelect },
      comments: {
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: {
          target: true,
          body: true,
          quotedText: true,
          createdAt: true,
          author: isStaff && { select: { discordDisplayName: true } },
        },
      },
    },
  });
  if (!sheet) return null;

  const affiliation = [
    sheet.primaryClass && ["Premier choix", sheet.primaryClass.name, sheet.primaryRole?.name],
    sheet.secondaryClass && ["Second choix", sheet.secondaryClass.name, sheet.secondaryRole?.name],
    sheet.assignedClass && [
      "Classe attribuée",
      getCharacterClassDefinition(sheet.assignedClass).label,
    ],
    sheet.overrideClass && [
      "Affiliation fixée par le staff",
      sheet.overrideClass.name,
      sheet.overrideRole?.name,
    ],
  ].flatMap((entry) => {
    if (!entry) return [];
    const [label, name, role] = entry;
    return name
      ? [`- ${label} : ${markdownInline(name)}${role ? ` · ${markdownInline(role)}` : ""}`]
      : [];
  });
  const heightCm = Math.round(
    sheet.heightMeters > 10 ? sheet.heightMeters : sheet.heightMeters * 100
  );
  const sections = [
    ["Description", sheet.description],
    ["Histoire", sheet.background],
    ["Membres du groupe RP déclarés", sheet.additionalComments],
  ].flatMap(([label, value]) => (value ? [`## ${label}\n\n${markdownQuote(value)}`] : []));
  const comments = sheet.comments.map((comment) => {
    const author = isStaff ? (comment.author?.discordDisplayName ?? "Ex-staff") : "Équipe RP";
    return [
      `**${exportDate(comment.createdAt)} · ${markdownInline(author)} · ${commentTargetLabels[comment.target]}**`,
      ...(comment.quotedText ? [`Passage :\n${markdownQuote(comment.quotedText)}`, ""] : []),
      markdownQuote(comment.body),
    ].join("\n");
  });
  return document(
    `Fiche RP · ${sheet.name || "Personnage"}`,
    [
      `- Joueur : ${markdownInline(playerName(sheet.player))}`,
      `- Personnage : ${characterStatusLabels[sheet.status]} · Fiche : ${characterSheetStatusLabels[sheet.reviewStatus]}`,
      sheet.nickname && `- Surnom : ${markdownInline(sheet.nickname)}`,
      `- Âge : ${sheet.age} ans · Genre : ${sheet.gender} · Taille : ${heightCm} cm`,
      sheet.civilStatus && `- Métier : ${markdownInline(sheet.civilStatus)}`,
    ]
      .filter(Boolean)
      .join("\n"),
    affiliation.length ? ["## Affiliation", ...affiliation].join("\n") : "",
    ...sections,
    [
      `## Compétences (sur ${MAX_SKILL_POINTS})`,
      SKILL_DEFINITIONS.map(({ field, label }) => `${label} ${sheet[field]}`).join(" · "),
    ].join("\n\n"),
    comments.length ? ["## Retours d’évaluation (heure de Paris)", ...comments].join("\n\n") : ""
  );
}

export async function getMarkdownExport(
  kind: string,
  id: string,
  characterId: string | null,
  context: ExportContext
) {
  const { isStaff, viewer } = context;
  if (!isStaff && viewer.registrationStatus === RegistrationStatus.REJECTED) return null;

  switch (kind) {
    case "ticket":
      return exportTicket(id, context);
    case "fiche-rp": {
      const canView = isStaff
        ? characterSheetViewerRoles.includes(viewer.role)
        : isRegistrationStatusAtLeast(
            viewer.registrationStatus,
            RegistrationStatus.WHITELIST_IN_PROGRESS
          );
      return canView ? exportCharacterSheet(id, context) : null;
    }
    case "suivi-rp":
    case "suivi-groupe": {
      const canView = isStaff
        ? rpTrackingStaffRoles.includes(viewer.role)
        : viewer.registrationStatus === RegistrationStatus.WHITELISTED &&
          (await getGlobalSettings()).rpTrackingAccessEnabled;
      if (!canView) return null;
      return kind === "suivi-rp"
        ? exportPersonalTracking(id, characterId, context)
        : exportGroupTracking(id, context);
    }
    default:
      return null;
  }
}
