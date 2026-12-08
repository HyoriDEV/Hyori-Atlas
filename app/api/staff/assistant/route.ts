import { getCurrentUser } from "@/lib/dal";
import { staffAssistantItem } from "@/lib/navigation";
import { checkRateLimit } from "@/lib/rate-limiter";
import {
  AssistantError,
  askStaffAssistant,
  isAssistantConfigured,
  type AssistantMessage,
} from "@/lib/services/staff-assistant-service";

export const dynamic = "force-dynamic";

const MAX_MESSAGES = 20;
const MAX_MESSAGE_LENGTH = 4000;

function parseMessages(body: unknown): AssistantMessage[] | null {
  if (!body || typeof body !== "object" || !("messages" in body)) return null;
  const raw = (body as { messages: unknown }).messages;
  if (!Array.isArray(raw) || raw.length === 0) return null;

  const messages = raw.slice(-MAX_MESSAGES).map((item) => {
    if (!item || typeof item !== "object") return null;
    const { role, content } = item as { role?: unknown; content?: unknown };
    if ((role !== "user" && role !== "assistant") || typeof content !== "string") return null;
    const trimmed = content.trim().slice(0, MAX_MESSAGE_LENGTH);
    return trimmed ? { role, content: trimmed } : null;
  });

  if (messages.some((m) => m === null)) return null;
  const valid = messages as AssistantMessage[];
  // L'API exige un premier et un dernier message côté utilisateur.
  while (valid.length && valid[0].role !== "user") valid.shift();
  if (!valid.length || valid[valid.length - 1].role !== "user") return null;
  return valid;
}

// POST /api/staff/assistant { messages: [{ role, content }] } → { reply }
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ error: "Non connecté" }, { status: 401 });
  }
  if (!staffAssistantItem.roles.includes(user.role)) {
    return Response.json({ error: "Accès refusé" }, { status: 403 });
  }
  if (!isAssistantConfigured()) {
    return Response.json({ error: "Assistant non configuré" }, { status: 503 });
  }

  const limit = checkRateLimit(`staff-assistant:${user.id}`, 20, 10 * 60 * 1000);
  if (!limit.allowed) {
    return Response.json(
      { error: "Trop de questions, réessaie dans quelques minutes" },
      { status: 429 }
    );
  }

  const messages = parseMessages(await request.json().catch(() => null));
  if (!messages) {
    return Response.json({ error: "Requête invalide" }, { status: 400 });
  }

  try {
    const reply = await askStaffAssistant(messages);
    return Response.json({ reply });
  } catch (error) {
    if (error instanceof AssistantError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    console.error("[staff/assistant]", error);
    return Response.json({ error: "Erreur de l'assistant" }, { status: 502 });
  }
}
