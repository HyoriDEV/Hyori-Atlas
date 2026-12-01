import type { ReactNode } from "react";
import { ArrowSquareOut } from "@phosphor-icons/react/dist/ssr";

const linkPattern = /(^|[\s([{<"'«])((?:https?:\/\/|www\.)[^\s<>"'«»]+)/giu;

function stripTrailingPunctuation(value: string) {
  let url = value.replace(/[.,;:!?]+$/, "");
  for (const [open, close] of [
    ["(", ")"],
    ["[", "]"],
    ["{", "}"],
  ]) {
    const excess = url.split(close).length - url.split(open).length;
    for (let count = 0; count < excess && url.endsWith(close); count++) {
      url = url.slice(0, -1);
    }
  }
  return url;
}

export function ServiceDetailValue({ value, linkLabel }: { value: string; linkLabel?: string }) {
  const parts: ReactNode[] = [];
  let cursor = 0;

  for (const match of value.matchAll(linkPattern)) {
    const start = match.index + match[1].length;
    const raw = stripTrailingPunctuation(match[2]);
    const href = /^www\./i.test(raw) ? `https://${raw}` : raw;
    if (!URL.canParse(href)) continue;

    const url = new URL(href);
    const host = url.host.replace(/^www\./, "");
    parts.push(
      value.slice(cursor, start),
      <a
        key={start}
        href={url.href}
        target="_blank"
        rel="noopener noreferrer"
        className="text-primary rounded-sm font-medium wrap-anywhere underline decoration-current/40 underline-offset-3 hover:decoration-current focus-visible:ring-2 focus-visible:ring-current focus-visible:outline-none"
      >
        {linkLabel ? `${linkLabel} · ${host}` : host}
        <ArrowSquareOut aria-hidden="true" className="ml-1 inline size-3.5 align-text-bottom" />
        <span className="sr-only"> (nouvel onglet)</span>
      </a>
    );
    cursor = start + raw.length;
  }

  return (
    <>
      {parts}
      {value.slice(cursor)}
    </>
  );
}
