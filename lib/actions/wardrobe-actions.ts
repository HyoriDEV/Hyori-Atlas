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
    else if (action === "apply" || action === "delete" || action === "reset")
      await changeWardrobe(user.id, "Atlas", sheetId, { action, id: action === "reset" ? "" : id });
    else throw new WardrobeError("Action invalide.");
    revalidatePath("/player/wardrobe");
    return {
      ok: true,
      addedId,
      message:
        action === "upload"
          ? "Skin ajouté."
          : action === "apply"
            ? "Sélection enregistrée. En jeu, la permission est nécessaire."
            : action === "reset"
              ? "Skin officiel sélectionné."
              : "Garde-robe mise à jour.",
    };
  } catch (error) {
    if (error instanceof WardrobeError) return { ok: false, message: error.message };
    console.error("[wardrobe]", error instanceof Error ? error.name : "error");
    return { ok: false, message: "Opération impossible. Réessaie dans quelques instants." };
  }
}
export async function moderateWardrobe(form: FormData) {
  const admin = await requireRole(["ADMIN"]);
  const action = form.get("action");
  if (action !== "delete" && action !== "suspend" && action !== "resume") return;
  await moderate(String(form.get("userId")), admin.id, action, String(form.get("id") ?? ""));
  revalidatePath("/staff/settings/wardrobe");
  revalidatePath("/player", "layout");
}
