import "server-only";

import DOMPurify from "isomorphic-dompurify";

import { getParisParts } from "@/lib/date";
import { MessageAuthorType } from "@/lib/generated/prisma/enums";
import type { SerializedConversationMessage } from "@/lib/services/conversation-events";

export function markdownInline(text: string): string {
  return text
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[\\`*_\[\]<>~]/g, "\\$&");
}

export function markdownQuote(text: string): string {
  return text.replace(/\r\n?/g, "\n").replace(/^/gm, "> ");
}

export function exportDate(date: Date | string): string {
  const { yearStr, monthPadded, dayPadded, hourPadded, minutePadded } = getParisParts(
    new Date(date)
  );
  return `${yearStr}-${monthPadded}-${dayPadded} ${hourPadded}:${minutePadded}`;
}

export function markdownLink(label: string, href: string, origin: string): string {
  try {
    const url = new URL(href, origin);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return "";
    return `[${markdownInline(label)}](<${url.href}>)`;
  } catch {
    return "";
  }
}

export function chapterMarkdown(html: string, origin: string): string {
  const root = DOMPurify.sanitize(html, { RETURN_DOM: true, USE_PROFILES: { html: true } });

  function render(node: Node): string {
    if (node.nodeType === 3) {
      return (node.textContent ?? "").replace(/\s+/g, " ").replace(/[\\`*_\[\]<>~]/g, "\\$&");
    }
    if (node.nodeType !== 1) return "";

    const element = node as Element;
    const tag = element.tagName;
    const content = Array.from(element.childNodes, render).join("");
    const text = content.trim();
    switch (tag) {
      case "P":
      case "DIV":
        return text ? `\n${text}\n` : "";
      case "BR":
        return "\n";
      case "H1":
      case "H2":
      case "H3":
      case "H4":
      case "H5":
      case "H6":
        return `\n${"#".repeat(Math.min(6, Number(tag[1]) + 3))} ${text}\n`;
      case "STRONG":
      case "B":
        return text ? content.replace(text, () => `**${text}**`) : "";
      case "EM":
      case "I":
        return text ? content.replace(text, () => `*${text}*`) : "";
      case "S":
      case "DEL":
        return text ? content.replace(text, () => `~~${text}~~`) : "";
      case "A": {
        const href = element.getAttribute("href");
        return (
          (href && markdownLink(element.textContent?.trim() || "Lien", href, origin)) || content
        );
      }
      case "IMG": {
        const src = element.getAttribute("src");
        const label = element.getAttribute("alt")?.trim() || "Image";
        const link = src && markdownLink(label, src, origin);
        return link ? `\n${link}\n` : `[${markdownInline(label)}]`;
      }
      case "BLOCKQUOTE":
        return `\n${markdownQuote(text)}\n`;
      case "UL":
      case "OL": {
        const start = Number(element.getAttribute("start") ?? 1);
        const items = Array.from(element.children, (item, index) => {
          const prefix = tag === "UL" ? "- " : `${start + index}. `;
          const body = render(item).trim();
          return prefix + body.replace(/\n(?=.)/g, "\n" + " ".repeat(prefix.length));
        });
        return `\n${items.join("\n")}\n`;
      }
      case "PRE":
      case "CODE": {
        const code = element.textContent ?? "";
        let maxBackticks = 0;
        for (const [run] of code.matchAll(/`+/g)) {
          maxBackticks = Math.max(maxBackticks, run.length);
        }
        const fence = "`".repeat(Math.max(tag === "PRE" ? 3 : 1, maxBackticks + 1));
        return tag === "PRE" ? `\n${fence}\n${code}\n${fence}\n` : `${fence} ${code} ${fence}`;
      }
      case "HR":
        return "\n---\n";
      default:
        return content;
    }
  }

  return Array.from(root.childNodes, render).join("").trim();
}

export function chaptersMarkdown(chapters: { title: string; content: string }[], origin: string) {
  return [
    "## Trame",
    ...chapters.map((chapter, index) => {
      const title = markdownInline(chapter.title) || "Sans titre";
      return [`### ${index + 1}. ${title}`, chapterMarkdown(chapter.content, origin)]
        .filter(Boolean)
        .join("\n\n");
    }),
    ...(chapters.length === 0 ? ["Aucun chapitre."] : []),
  ].join("\n\n");
}

export function conversationMarkdown(
  messages: SerializedConversationMessage[],
  { origin, isStaff }: { origin: string; isStaff: boolean }
) {
  const discussion = messages.map((message) => {
    const author =
      message.authorName || (message.authorType === MessageAuthorType.STAFF ? "Staff" : "Joueur");
    const label =
      message.authorType === MessageAuthorType.SYSTEM
        ? "Système"
        : `${markdownInline(author)}${isStaff && message.authorType === MessageAuthorType.STAFF ? " (staff)" : ""}`;
    const linkHref =
      !isStaff && message.linkHref?.startsWith("/staff/tickets/")
        ? message.linkHref.replace("/staff/tickets/", "/player/tickets/")
        : message.linkHref;
    const links = [
      message.imageUrl && markdownLink("Image jointe", message.imageUrl, origin),
      linkHref && markdownLink(message.linkLabel || "Lien", linkHref, origin),
    ].filter(Boolean);
    const content = [message.body, links.join(" · ")].filter(Boolean).join("\n\n");
    return [`**${exportDate(message.createdAt)} · ${label}**`, content && markdownQuote(content)]
      .filter(Boolean)
      .join("\n");
  });
  return ["## Discussion", ...(discussion.length ? discussion : ["Aucun message."])].join("\n\n");
}
