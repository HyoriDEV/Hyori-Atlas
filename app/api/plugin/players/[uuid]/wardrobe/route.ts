import { jsonError, jsonOk, requirePluginAuth, readJsonBody } from "@/lib/api/plugin-auth";
import { parseMinecraftUuid, findUserByMinecraftUuid } from "@/lib/api/plugin-players";
import { wardrobe, changeWardrobe, WardrobeCooldownError, WardrobeError } from "@/lib/services/wardrobe";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ uuid: string }> };

async function handle(request: Request, { params }: Context) {
  const denied = requirePluginAuth(request);
  if (denied) return denied;
  const uuid = parseMinecraftUuid((await params).uuid);
  if (!uuid) return jsonError("UUID invalide.", 400);
  const user = await findUserByMinecraftUuid(uuid);
  const empty = () => jsonOk({ available: false, skins: [] });
  if (!user) return empty();
  try {
    if (request.method === "POST") {
      const data = await readJsonBody(request);
      if (!data || typeof data.sheetId !== "string" || typeof data.id !== "string")
        return jsonError("Sélection invalide.", 400);
      const admin = parseMinecraftUuid(data.adminUuid);
      if (data.adminUuid !== undefined && !admin) return jsonError("Administrateur invalide.", 400);
      const cooldown = data.cooldownSeconds;
      if (cooldown !== undefined && (typeof cooldown !== "number" || !Number.isInteger(cooldown) ||
          cooldown < 0 || cooldown > 2_147_483_647))
        return jsonError("Délai de changement invalide.", 400);
      await changeWardrobe(
        user.id,
        "Minecraft",
        data.sheetId,
        { action: data.id ? "apply" : "reset", id: data.id },
        uuid,
        admin ?? undefined,
        cooldown
      );
    }
    const result = await wardrobe(user.id, false);
    if (result.uuid !== uuid) return empty();
    return jsonOk({
      available: true,
      sheetId: result.sheetId,
      skins: result.skins.map(({ id, name, value, signature, active }) => ({
        id,
        name,
        value,
        signature,
        active,
      })),
    });
  } catch (error) {
    if (error instanceof WardrobeCooldownError)
      return jsonError(error.message, 409, { error: "SKIN_COOLDOWN", remainingSeconds: error.remainingSeconds });
    if (error instanceof WardrobeError)
      return request.method === "GET" ? empty() : jsonError(error.message, 409);
    throw error;
  }
}
export { handle as GET, handle as POST };
