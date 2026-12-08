import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

// URL MCP personnelle : /api/mcp/<userId>.<signature>
// Signature HMAC du userId. Changer MCP_SECRET révoque toutes les URL.
// Le rôle staff est revérifié à chaque requête : un staff retiré perd l'accès.

function getSecret() {
  const secret = process.env.MCP_SECRET || process.env.AUTH_SECRET;
  if (!secret) throw new Error("MCP_SECRET ou AUTH_SECRET manquant");
  return secret;
}

function sign(userId: string) {
  return createHmac("sha256", getSecret()).update(`mcp:${userId}`).digest("base64url");
}

export function createMcpToken(userId: string) {
  return `${userId}.${sign(userId)}`;
}

export function verifyMcpToken(token: string): string | null {
  const dot = token.lastIndexOf(".");
  if (dot <= 0) return null;
  const userId = token.slice(0, dot);
  const given = Buffer.from(token.slice(dot + 1));
  const expected = Buffer.from(sign(userId));
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  return userId;
}

export function getMcpUrl(userId: string) {
  const base = process.env.AUTH_URL || process.env.NEXTAUTH_URL || "https://hyori-rp.fr";
  return `${new URL(base).origin}/api/mcp/${createMcpToken(userId)}`;
}
