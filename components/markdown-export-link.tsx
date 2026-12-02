import { DownloadSimple } from "@phosphor-icons/react/dist/ssr";

import { buttonVariants } from "@/components/ui/button";
import type { MarkdownExportKind } from "@/lib/services/markdown-export-service";

export function MarkdownExportLink({
  kind,
  id,
  staff = false,
  characterId,
  iconOnly = false,
}: {
  kind: MarkdownExportKind;
  id: string;
  staff?: boolean;
  characterId?: string;
  iconOnly?: boolean;
}) {
  const params = new URLSearchParams();
  if (staff) params.set("scope", "staff");
  if (characterId) params.set("characterId", characterId);
  const query = params.size > 0 ? `?${params}` : "";

  return (
    <a
      href={`/api/exports/${kind}/${encodeURIComponent(id)}${query}`}
      download
      title={iconOnly ? "Exporter en Markdown" : undefined}
      aria-label={iconOnly ? "Exporter en Markdown" : undefined}
      className={buttonVariants({ variant: "outline", size: iconOnly ? "icon" : "sm" })}
    >
      <DownloadSimple />
      {!iconOnly && "Exporter en Markdown"}
    </a>
  );
}
