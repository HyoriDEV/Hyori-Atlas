import { DownloadSimple } from "@phosphor-icons/react/dist/ssr";

import { buttonVariants } from "@/components/ui/button";
import type { MarkdownExportKind } from "@/lib/services/markdown-export-service";
import { cn } from "@/lib/utils";

export function MarkdownExportLink({
  kind,
  id,
  staff = false,
  characterId,
}: {
  kind: MarkdownExportKind;
  id: string;
  staff?: boolean;
  characterId?: string;
}) {
  const params = new URLSearchParams();
  if (staff) params.set("scope", "staff");
  if (characterId) params.set("characterId", characterId);
  const query = params.size > 0 ? `?${params}` : "";

  return (
    <a
      href={`/api/exports/${kind}/${encodeURIComponent(id)}${query}`}
      download
      title="Exporter en Markdown"
      aria-label="Exporter en Markdown"
      className={cn(buttonVariants({ variant: "outline", size: "icon" }))}
    >
      <DownloadSimple />
    </a>
  );
}
