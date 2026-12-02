import { getCurrentUser } from "@/lib/dal";
import { getMarkdownExport } from "@/lib/services/markdown-export-service";

const cacheHeaders = { "Cache-Control": "private, no-store" };

export async function GET(
  request: Request,
  { params }: { params: Promise<{ kind: string; id: string }> }
) {
  const viewer = await getCurrentUser();
  if (!viewer) return new Response(null, { status: 401, headers: cacheHeaders });

  const { kind, id } = await params;
  const url = new URL(request.url);
  const origin = new URL(process.env.AUTH_URL || process.env.NEXTAUTH_URL || url.origin).origin;
  const result = await getMarkdownExport(kind, id, url.searchParams.get("characterId"), {
    viewer,
    isStaff: url.searchParams.get("scope") === "staff",
    origin,
  });
  if (!result) return new Response(null, { status: 404, headers: cacheHeaders });

  const slug = result.title
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "");
  const filename = `${Array.from(slug).slice(0, 60).join("").replace(/-$/, "")}.md`;
  return new Response(result.content, {
    headers: {
      ...cacheHeaders,
      "Content-Type": "text/markdown; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": `attachment; filename="${kind}.md"; filename*=UTF-8''${encodeURIComponent(filename)}`,
    },
  });
}
