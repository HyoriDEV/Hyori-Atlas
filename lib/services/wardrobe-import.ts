import "server-only";
import { createHash } from "node:crypto";
import sharp from "sharp";
import { prisma } from "@/lib/prisma";
import { changeWardrobe, wardrobe, skinName, WardrobeError } from "./wardrobe";

async function sign(png: Buffer, model: string) {
  const form = new FormData();
  form.set("file", new Blob([new Uint8Array(png)], { type: "image/png" }), "skin.png");
  form.set("variant", model);
  form.set("visibility", "unlisted");
  const key = process.env.HYORI_MINESKIN_KEY?.trim();
  const response = await fetch("https://api.mineskin.org/v2/generate", {
    method: "POST",
    body: form,
    signal: AbortSignal.timeout(60000),
    headers: { "User-Agent": "HyoriAtlas/1.0", ...(key ? { Authorization: "Bearer " + key } : {}) },
  });
  if (response.status === 429)
    throw new WardrobeError("MineSkin limite les imports. Réessaie dans quelques instants.");
  if (!response.ok)
    throw new WardrobeError("Signature MineSkin impossible (HTTP " + response.status + ").");
  const data = (await response.json()).skin?.texture?.data;
  if (typeof data?.value !== "string" || typeof data?.signature !== "string" || !data.signature)
    throw new WardrobeError("Signature MineSkin absente.");
  const skin = JSON.parse(Buffer.from(data.value, "base64").toString("utf8")).textures?.SKIN;
  const url = new URL(skin.url);
  if (
    url.hostname !== "textures.minecraft.net" ||
    !/^\/texture\/[0-9a-f]+$/i.test(url.pathname) ||
    (skin.metadata?.model ?? "classic") !== model
  )
    throw new WardrobeError("Texture ou modèle de bras incompatible.");
  return {
    value: data.value as string,
    signature: data.signature as string,
    url: "https://textures.minecraft.net" + url.pathname,
  };
}

export async function uploadSkin(userId: string, sheetId: string, form: FormData) {
  const name = skinName(String(form.get("name") ?? ""));
  const model = form.get("model");
  const file = form.get("file");
  if (
    !(file instanceof File) ||
    !file.size ||
    file.size > 131072 ||
    !(model === "slim" || model === "classic")
  )
    throw new WardrobeError("Choisis un PNG de 128 Ko maximum et un modèle de bras.");
  const current = await wardrobe(userId, true);
  if (current.sheetId !== sheetId || current.skins.length >= current.limit)
    throw new WardrobeError("Garde-robe pleine ou personnage modifié.");
  if (current.skins.some((s) => s.name.toLowerCase() === name.toLowerCase()))
    throw new WardrobeError("Ce nom est déjà utilisé.");
  let png: Buffer;
  try {
    const bytes = Buffer.from(await file.arrayBuffer());
    if (!bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"))) throw new Error();
    const image = sharp(bytes, { limitInputPixels: 4096, failOn: "warning" });
    const meta = await image.metadata();
    if (meta.format !== "png" || meta.width !== 64 || meta.height !== 64 || (meta.pages ?? 1) !== 1)
      throw new Error();
    png = await image.ensureAlpha().png().toBuffer();
  } catch {
    throw new WardrobeError("Le fichier doit être un PNG valide de 64 × 64 pixels.");
  }
  const hash = createHash("sha256").update(model).update(png).digest("hex");
  if (current.skins.some((s) => s.hash === hash)) throw new WardrobeError("Ce skin existe déjà.");
  await changeWardrobe(userId, "Atlas", sheetId, { action: "reserve" });
  const cached = await prisma.wardrobeSkin.findFirst({
    where: { hash },
    select: { value: true, signature: true, url: true },
  });
  const texture = cached ?? (await sign(png, model));
  return changeWardrobe(userId, "Atlas", sheetId, {
    action: "upload",
    skin: { name, model, hash, ...texture },
  });
}
