"use server";
import { requireUser, requireRole } from "@/lib/dal";
import { changeWardrobe, moderate, skinName, WardrobeError } from "@/lib/services/wardrobe";
import { uploadSkin } from "@/lib/services/wardrobe-import";
import { revalidatePath } from "next/cache";

export async function wardrobeAction(form: FormData) {
  const user = await requireUser();
  const sheetId = String(form.get("sheetId") ?? "");
  const id = String(form.get("id") ?? "");
  const action = form.get("action");
  try {
    let addedId: string | undefined;
    if (action === "upload") addedId = await uploadSkin(user.id, sheetId, form);
    else if (action === "rename")
      await changeWardrobe(user.id, "Atlas", sheetId, {
        action,
        id,
        name: skinName(String(form.get("name") ?? "")),
      });
    else if (action === "delete") await changeWardrobe(user.id, "Atlas", sheetId, { action, id });
    else throw new WardrobeError("Action invalide.");
    revalidatePath("/player/wardrobe");
    return {
      ok: true,
      addedId,
      message:
        action === "upload"
          ? "Skin ajouté."
          : action === "rename"
            ? "Skin renommé."
            : "Skin supprimé.",
    };
  } catch (error) {
    if (error instanceof WardrobeError) return { ok: false, message: error.message };
    console.error("[wardrobe]", error instanceof Error ? error.name : "error");
    return { ok: false, message: "Opération impossible. Réessaie dans quelques instants." };
  }
}
export async function moderateWardrobe(
  userId: string,
  action: "delete" | "suspend" | "resume",
  skinId?: string
) {
  const admin = await requireRole(["ADMIN"]);
  if (
    typeof userId !== "string" ||
    !userId ||
    userId.length > 128 ||
    (action !== "delete" && action !== "suspend" && action !== "resume") ||
    (action === "delete" && (typeof skinId !== "string" || !skinId))
  ) {
    return { ok: false, message: "Action invalide." };
  }

  try {
    await moderate(userId, admin.id, action, skinId ?? "");
    revalidatePath("/staff/skins");
    revalidatePath(`/staff/atlas/${encodeURIComponent(userId)}`);
    if (action === "delete") revalidatePath("/player/wardrobe");
    else revalidatePath("/player", "layout");
    return { ok: true, message: moderationMessages[action] };
  } catch (error) {
    if (error instanceof WardrobeError) return { ok: false, message: error.message };
    console.error("[wardrobe/moderation]", error instanceof Error ? error.name : "error");
    return { ok: false, message: "La modification de la garde-robe a échoué." };
  }
}

const moderationMessages = {
  delete: "Skin supprimé.",
  suspend: "Garde-robe suspendue.",
  resume: "Garde-robe réactivée.",
};
