import { prisma } from "@/lib/prisma";
import { staffMcpItem } from "@/lib/navigation";
import { checkRateLimit } from "@/lib/rate-limiter";
import { verifyMcpToken } from "@/lib/mcp/token";
import { ToolInputError, mcpTools, type McpUser } from "@/lib/mcp/tools";

export const dynamic = "force-dynamic";

// Serveur MCP (transport Streamable HTTP, sans état, réponses JSON).
// URL personnelle par staff : /api/mcp/<token> (voir lib/mcp/token.ts).

const SUPPORTED_VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"];

const SERVER_INSTRUCTIONS =
  "Outils du staff de Hyori, serveur Minecraft RP (Japon, ère Bakumatsu). " +
  "Pour une question sur un joueur : rechercher_joueur puis fiche_personnage. " +
  "Pour une question de règle : reglement, et cite l'article. N'invente jamais de règle. " +
  "Tickets : lister_tickets puis lire_ticket. Historique d'un joueur : sanctions_joueur, " +
  "notes_staff_joueur, suivi_rp_joueur (puis suivi_rp_groupe pour un groupe).";

type JsonRpcRequest = { jsonrpc?: string; id?: string | number | null; method?: string; params?: unknown };

const rpcResult = (id: JsonRpcRequest["id"], result: unknown) => ({ jsonrpc: "2.0", id, result });
const rpcError = (id: JsonRpcRequest["id"], code: number, message: string) => ({
  jsonrpc: "2.0",
  id: id ?? null,
  error: { code, message },
});

async function handle(request: JsonRpcRequest, user: McpUser, userLabel: string) {
  const { id, method } = request;
  const params = (request.params ?? {}) as Record<string, unknown>;

  switch (method) {
    case "initialize": {
      const asked = typeof params.protocolVersion === "string" ? params.protocolVersion : "";
      return rpcResult(id, {
        protocolVersion: SUPPORTED_VERSIONS.includes(asked) ? asked : SUPPORTED_VERSIONS[0],
        capabilities: { tools: {} },
        serverInfo: { name: "hyori-atlas", version: "1.0.0" },
        instructions: SERVER_INSTRUCTIONS,
      });
    }
    case "ping":
      return rpcResult(id, {});
    case "tools/list":
      return rpcResult(id, {
        tools: mcpTools.map(({ name, description, inputSchema }) => ({
          name,
          description,
          inputSchema,
          annotations: { readOnlyHint: true },
        })),
      });
    case "tools/call": {
      const tool = mcpTools.find((t) => t.name === params.name);
      if (!tool) return rpcError(id, -32602, `Outil inconnu : ${String(params.name)}`);
      const args = (params.arguments ?? {}) as Record<string, unknown>;
      console.info(`[mcp] ${userLabel} → ${tool.name}`);
      try {
        const text = await tool.run(args, user);
        return rpcResult(id, { content: [{ type: "text", text }] });
      } catch (error) {
        if (!(error instanceof ToolInputError)) console.error("[mcp]", tool.name, error);
        const message = error instanceof ToolInputError ? error.message : "Erreur interne";
        return rpcResult(id, { content: [{ type: "text", text: message }], isError: true });
      }
    }
    default:
      return rpcError(id, -32601, `Méthode non supportée : ${String(method)}`);
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const userId = verifyMcpToken(token);
  const user = userId ? await prisma.user.findUnique({ where: { id: userId } }) : null;
  if (!user || !staffMcpItem.roles.includes(user.role)) {
    return Response.json(rpcError(null, -32001, "Accès refusé"), { status: 401 });
  }

  if (!checkRateLimit(`mcp:${user.id}`, 60, 60 * 1000).allowed) {
    return Response.json(rpcError(null, -32002, "Trop de requêtes"), { status: 429 });
  }

  const body = (await request.json().catch(() => null)) as JsonRpcRequest | JsonRpcRequest[] | null;
  if (!body || typeof body !== "object") {
    return Response.json(rpcError(null, -32700, "JSON invalide"), { status: 400 });
  }

  const userLabel = user.minecraftUsername ?? user.discordUsername;
  const batch = Array.isArray(body) ? body.slice(0, 20) : [body];
  // Les notifications (sans id) n'attendent pas de réponse.
  const requests = batch.filter((r) => r && r.id !== undefined && r.id !== null);
  if (!requests.length) return new Response(null, { status: 202 });

  const responses = await Promise.all(requests.map((r) => handle(r, { id: user.id, role: user.role }, userLabel)));
  return Response.json(Array.isArray(body) ? responses : responses[0]);
}

// Pas de flux SSE côté serveur : le client se contente des réponses POST.
export function GET() {
  return new Response(null, { status: 405, headers: { Allow: "POST" } });
}

export function DELETE() {
  return new Response(null, { status: 405, headers: { Allow: "POST" } });
}
