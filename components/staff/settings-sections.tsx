import {
  Pulse,
  Browsers,
  CaretDown,
  CaretRight,
  Cube,
  DiscordLogo,
  HouseLine,
  Images,
  SlidersHorizontal,
  Storefront,
  Ticket,
} from "@phosphor-icons/react";
import { cn } from "@/lib/utils";

const groups = [
  {
    title: "Espace joueur",
    items: [
      {
        id: "modules",
        label: "Accès joueurs",
        icon: SlidersHorizontal,
        description: "Choisissez les fonctionnalités ouvertes aux joueurs sur Atlas.",
      },
      {
        id: "services",
        label: "Services",
        icon: Storefront,
        description:
          "Choisissez les demandes que les joueurs peuvent déposer. Le staff garde accès aux dossiers en cours.",
      },
      {
        id: "retention",
        label: "Alertes d’activité",
        icon: Pulse,
        description:
          "Réglez les seuils utilisés par les badges des profils et le tableau d’intervention du staff.",
      },
    ],
  },
  {
    title: "Site public",
    items: [
      {
        id: "countdown",
        label: "Accueil",
        icon: HouseLine,
        description:
          "Préparez le compte à rebours, le texte de présentation et la vidéo d’accueil.",
      },
      {
        id: "pages",
        label: "Pages publiques",
        icon: Browsers,
        description: "Choisissez les pages que les visiteurs peuvent consulter.",
      },
      {
        id: "gallery",
        label: "Galerie",
        icon: Images,
        description: "Réglez la publication des captures et les catégories proposées aux joueurs.",
      },
    ],
  },
  {
    title: "Outils du staff",
    items: [
      {
        id: "tickets",
        label: "Tickets",
        icon: Ticket,
        description:
          "Organisez les formulaires de demande et attribuez les rôles staff autorisés à les consulter.",
      },
      {
        id: "discord",
        label: "Discord",
        icon: DiscordLogo,
        description: "Choisissez où envoyer les notifications du staff et quels rôles mentionner.",
      },
      {
        id: "minecraft",
        label: "Minecraft",
        icon: Cube,
        description:
          "Configurez la connexion au serveur, la liaison des comptes et la synchronisation des skins.",
      },
    ],
  },
] as const;

export type SettingsSectionId = (typeof groups)[number]["items"][number]["id"];

export function SettingsNavigation({
  active,
  onSelect,
}: {
  active: SettingsSectionId;
  onSelect: (id: SettingsSectionId) => void;
}) {
  return (
    <nav
      aria-label="Rubriques des paramètres"
      className="bg-background sticky top-0 z-20 min-w-0 self-start"
    >
      <div className="relative lg:hidden">
        <select
          aria-label="Rubrique des paramètres"
          value={active}
          onChange={(event) => onSelect(event.target.value as SettingsSectionId)}
          className="bg-card focus-visible:ring-ring h-11 w-full appearance-none rounded-lg border px-4 pr-10 text-sm font-medium focus-visible:ring-2"
        >
          {groups.map((group) => (
            <optgroup key={group.title} label={group.title}>
              {group.items.map(({ id, label }) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <CaretDown
          aria-hidden
          className="text-primary pointer-events-none absolute top-3.5 right-4 size-4"
        />
      </div>
      <div className="hidden space-y-5 lg:block">
        {groups.map(({ title, items }) => (
          <div key={title}>
            <p className="text-muted-foreground mb-2 px-3 text-xs font-semibold tracking-wide">
              {title}
            </p>
            <ul className="space-y-0.5">
              {items.map(({ id, label, icon: Icon }) => (
                <li key={id}>
                  <button
                    type="button"
                    aria-current={id === active ? "true" : undefined}
                    aria-controls="settings-detail"
                    onClick={() => onSelect(id)}
                    className={cn(
                      "focus-visible:ring-ring flex w-full cursor-pointer items-center gap-2.5 rounded-md border border-transparent px-3 py-2 text-left text-sm focus-visible:ring-2",
                      id === active
                        ? "bg-primary/10 text-primary border-primary/20"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground"
                    )}
                  >
                    <Icon
                      aria-hidden
                      className="size-4 shrink-0"
                      weight={id === active ? "duotone" : "regular"}
                    />
                    {label}
                    {id === active && <CaretRight aria-hidden className="ml-auto size-3" />}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </nav>
  );
}

export function SettingsSectionHeading({ active }: { active: SettingsSectionId }) {
  const section = groups
    .map((group) => group.items)
    .flat()
    .find(({ id }) => id === active)!;
  return (
    <header className="mb-5">
      <h2
        id="settings-heading"
        className="font-heading scroll-mt-14 text-2xl font-semibold lg:scroll-mt-2"
      >
        {section.label}
      </h2>
      <p className="text-muted-foreground mt-1 text-sm leading-relaxed">{section.description}</p>
    </header>
  );
}
