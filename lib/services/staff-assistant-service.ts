import "server-only";
import fs from "node:fs/promises";
import path from "node:path";

import { prisma } from "@/lib/prisma";

// Assistant staff : répond aux questions du staff à partir du règlement (BDD)
// et des guides d'entretien (docs/). Aucun accès aux données joueurs ni aux actions.

export type AssistantMessage = { role: "user" | "assistant"; content: string };

const API_URL = "https://api.anthropic.com/v1/messages";
const DEFAULT_MODEL = "claude-haiku-5-5";
const MAX_TOKENS = 1024;
const CONTEXT_TTL_MS = 5 * 60 * 1000;

// Docs lus depuis docs/ (copié dans l'image prod). Absents → ignorés.
const DOC_FILES = ["WIG Nouveau Joueur.md", "WIG Ancien Joueur.md"];

let cachedContext: { text: string; builtAt: number } | null = null;

export function isAssistantConfigured() {
  return Boolean(process.env.ANTHROPIC_API_KEY);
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

async function buildRulesText() {
  const sections = await prisma.ruleSection.findMany({
    orderBy: [{ isPreface: "desc" }, { order: "asc" }],
    include: {
      articles: {
        orderBy: { order: "asc" },
        include: { rules: { orderBy: { order: "asc" } } },
      },
    },
  });

  return sections
    .map((section) => {
      const articles = section.articles
        .map((article) => {
          const items = article.rules.map((rule) => htmlToText(rule.content)).join("\n");
          return `### ${article.title}\n${items}`;
        })
        .join("\n\n");
      return `## ${section.title}\n${articles}`;
    })
    .join("\n\n");
}

async function readDoc(fileName: string) {
  try {
    return await fs.readFile(path.join(process.cwd(), "docs", fileName), "utf-8");
  } catch {
    return null;
  }
}

async function getContext() {
  if (cachedContext && Date.now() - cachedContext.builtAt < CONTEXT_TTL_MS) {
    return cachedContext.text;
  }

  const parts: string[] = [];
  const rules = await buildRulesText();
  if (rules) parts.push(`<document titre="Règlement du serveur">\n${rules}\n</document>`);

  for (const fileName of DOC_FILES) {
    const content = await readDoc(fileName);
    if (content) {
      parts.push(`<document titre="${fileName.replace(/\.md$/, "")}">\n${content}\n</document>`);
    }
  }

  const text = parts.join("\n\n");
  cachedContext = { text, builtAt: Date.now() };
  return text;
}

function buildSystemPrompt(context: string) {
  return `Tu es l'assistant du staff de Hyori, serveur Minecraft RP sérieux (Japon, ère Bakumatsu).
Tu réponds aux membres du staff sur le règlement et les procédures, en français, de façon courte et précise.

Règles :
- Appuie-toi uniquement sur les documents ci-dessous. Cite l'article ou la section concernée.
- Si la réponse n'est pas dans les documents, dis-le clairement et conseille de demander à un administrateur. N'invente jamais de règle.
- Tu n'as accès à aucune donnée joueur, ticket ou sanction, et tu ne peux effectuer aucune action.
- Pour un cas de sanction, rappelle les règles applicables sans trancher à la place du staff.

${context || "(Aucun document disponible pour le moment.)"}`;
}

export class AssistantError extends Error {
  constructor(
    message: string,
    public status: number
  ) {
    super(message);
  }
}

export async function askStaffAssistant(messages: AssistantMessage[]) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new AssistantError("Assistant non configuré", 503);

  const context = await getContext();

  const response = await fetch(API_URL, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL || DEFAULT_MODEL,
      max_tokens: MAX_TOKENS,
      // Contexte mis en cache côté API : les questions suivantes coûtent beaucoup moins cher.
      system: [
        { type: "text", text: buildSystemPrompt(context), cache_control: { type: "ephemeral" } },
      ],
      messages,
    }),
    signal: AbortSignal.timeout(60_000),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    console.error("[staff-assistant]", response.status, detail.slice(0, 500));
    if (response.status === 429 || response.status === 529) {
      throw new AssistantError("Assistant surchargé, réessaie dans un instant", 503);
    }
    throw new AssistantError("Erreur de l'assistant", 502);
  }

  const data = (await response.json()) as { content?: { type: string; text?: string }[] };
  const text = (data.content ?? [])
    .filter((block) => block.type === "text" && block.text)
    .map((block) => block.text)
    .join("\n")
    .trim();

  return text || "Pas de réponse.";
}
