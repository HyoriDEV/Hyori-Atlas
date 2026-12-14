import type { Metadata } from "next";
import { requireRole } from "@/lib/dal";
import { Role } from "@/lib/generated/prisma/enums";
import { prisma } from "@/lib/prisma";
import { getGlobalSettings } from "@/lib/services/settings-service";
import { getGalleryCategoriesConfig } from "@/lib/gallery-category-config";
import { getTicketConfigData } from "@/lib/actions/ticket-config-actions";
import { SettingsForm } from "@/components/staff/settings-form";

export const metadata: Metadata = {
  title: "Paramètres",
};

export default async function SettingsPage() {
  await requireRole([Role.ADMIN]);
  const [settings, discordTemplates, galleryCategories, ticketCategories] = await Promise.all([
    getGlobalSettings(),
    prisma.discordNotificationTemplate.findMany({
      select: {
        id: true,
        enabled: true,
        channelId: true,
        roleId: true,
      },
    }),
    getGalleryCategoriesConfig(),
    getTicketConfigData(),
  ]);

  return (
    <div className="flex w-full flex-col gap-6">
      <header className="space-y-1">
        <h1 className="font-heading text-2xl font-semibold">Paramètres</h1>
        <p className="text-muted-foreground text-sm">
          Administration du site Hyori Atlas et de l’espace joueur.
        </p>
      </header>

      <a className="text-sm underline underline-offset-4" href="/staff/settings/wardrobe">Gérer les skins et consulter l’historique</a>
      <SettingsForm
        defaultValues={settings}
        initialDiscordTemplates={discordTemplates}
        initialGalleryCategories={galleryCategories}
        initialTicketCategories={ticketCategories}
      />
    </div>
  );
}
