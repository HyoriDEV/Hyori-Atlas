import { requireActivePlayer } from "@/lib/dal";
import { wardrobe, WardrobeError, limit } from "@/lib/services/wardrobe";
import { notFound } from "next/navigation";
import { WardrobePanel } from "@/components/player/wardrobe-panel";

export const metadata = { title: "Garde-robe" };

export default async function WardrobePage() {
  const user = await requireActivePlayer();
  const data = await wardrobe(user.id, true).catch((error) => {
    if (error instanceof WardrobeError) notFound();
    throw error;
  });
  return (
    <WardrobePanel
      key={data.sheetId}
      sheetId={data.sheetId}
      character={data.character}
      limit={limit}
      username={data.user.minecraftUsername}
      officialUrl={data.user.minecraftSkinUrl}
      officialModel={data.user.minecraftSkinModel}
      skins={data.skins.map(({ id, name, model, url, active }) => ({
        id,
        name,
        model,
        url,
        active,
      }))}
    />
  );
}
