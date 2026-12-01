import type { VariantProps } from "class-variance-authority";

import type { badgeVariants } from "@/components/ui/badge";
import { ServiceRequestStatus, ServiceType } from "@/lib/generated/prisma/enums";

type BadgeVariant = NonNullable<VariantProps<typeof badgeVariants>["variant"]>;

/**
 * Section « Services » : demandes au staff séparées des tickets.
 * Les champs des formulaires sont définis ici ; les réponses sont stockées en JSON
 * (`ServiceRequest.details`), donc ajouter ou retirer un champ ne demande aucune migration.
 */

export const SERVICE_TITLE_MAX_LENGTH = 120;
export const SERVICE_TEXT_MAX_LENGTH = 200;
export const SERVICE_TEXTAREA_MAX_LENGTH = 2000;
export const SERVICE_STATUS_NOTE_MAX_LENGTH = 1000;

export type ServiceFieldKind = "text" | "textarea" | "choice";

export interface ServiceFieldOption {
  value: string;
  label: string;
}

export interface ServiceField {
  key: string;
  label: string;
  kind: ServiceFieldKind;
  required: boolean;
  placeholder?: string;
  help?: string;
  options?: ServiceFieldOption[];
  playerAccess?: "read-only" | "hidden";
  /** Pré-remplissage côté joueur : nom RP du personnage actif. */
  prefill?: "characterName";
}

export interface ServiceDefinition {
  type: ServiceType;
  label: string;
  shortLabel: string;
  description: string;
  titleLabel: string;
  titlePlaceholder: string;
  fields: ServiceField[];
}

export const materialCounterOptions = [
  { value: "port", label: "Port" },
  { value: "banque", label: "Banque" },
];

export const serviceDefinitions: ServiceDefinition[] = [
  {
    type: ServiceType.MATERIAL_ORDER,
    label: "Commande de matériaux",
    shortLabel: "Matériaux",
    description: "Demander des matériaux pour un projet RP.",
    titleLabel: "Objet de la commande",
    titlePlaceholder: "Ex. : Bois et pierre pour l'atelier",
    fields: [
      {
        key: "assignedCounter",
        label: "Comptoir attribué",
        kind: "choice",
        required: false,
        options: materialCounterOptions,
        playerAccess: "read-only",
      },
      {
        key: "counter",
        label: "Comptoir demandé à l’origine",
        kind: "choice",
        required: false,
        options: materialCounterOptions,
        playerAccess: "hidden",
      },
      {
        key: "character",
        label: "Personnage",
        kind: "text",
        required: true,
        placeholder: "Nom RP du personnage qui commande",
        prefill: "characterName",
      },
      {
        key: "items",
        label: "Matériaux et quantités",
        kind: "textarea",
        required: true,
        placeholder: "Une ligne par matériau, ex. :\n64 × bûches de chêne\n32 × pierre taillée",
      },
      {
        key: "payment",
        label: "Paiement prévu",
        kind: "text",
        required: false,
        playerAccess: "hidden",
      },
      {
        key: "notes",
        label: "Usage RP / remarques",
        kind: "textarea",
        required: false,
        placeholder: "À quoi serviront les matériaux, délai souhaité…",
      },
    ],
  },
  {
    type: ServiceType.BUILD_PRINT,
    label: "Print de construction",
    shortLabel: "Print",
    description: "Le staff place ton build par étapes progressives, en HRP.",
    titleLabel: "Nom du build",
    titlePlaceholder: "Ex. : Maison de thé du port",
    fields: [
      {
        key: "location",
        label: "Emplacement",
        kind: "text",
        required: true,
        placeholder: "Village et coordonnées X Y Z",
      },
      {
        key: "schematic",
        label: "Schéma ou images",
        kind: "text",
        required: true,
        placeholder: "Lien du .schem / .litematic ou des captures",
      },
      {
        key: "stages",
        label: "Étapes souhaitées",
        kind: "text",
        required: false,
        playerAccess: "hidden",
      },
      {
        key: "rpJustification",
        label: "Justification RP",
        kind: "textarea",
        required: true,
        placeholder: "Qui construit, avec quels matériaux, qui paie…",
      },
      {
        key: "notes",
        label: "Remarques",
        kind: "textarea",
        required: false,
      },
    ],
  },
  {
    type: ServiceType.CUSTOM_TRAME,
    label: "Trame sur mesure",
    shortLabel: "Trame",
    description: "Le staff prépare une trame pour ton groupe de joueurs.",
    titleLabel: "Titre de la trame",
    titlePlaceholder: "Ex. : Le marchand disparu",
    fields: [
      {
        key: "players",
        label: "Joueurs concernés",
        kind: "textarea",
        required: true,
        placeholder: "Pseudo et nom RP, un par ligne",
      },
      {
        key: "pitch",
        label: "Idée de départ",
        kind: "textarea",
        required: true,
        placeholder: "Ce que le groupe aimerait vivre, le point de départ…",
      },
      {
        key: "tone",
        label: "Ambiance voulue",
        kind: "text",
        required: false,
        placeholder: "Ex. : enquête, tension, intrigue politique",
      },
      {
        key: "availability",
        label: "Disponibilités",
        kind: "text",
        required: false,
        placeholder: "Soirs de RP où le groupe est présent",
      },
      {
        key: "limits",
        label: "Limites",
        kind: "textarea",
        required: false,
        placeholder: "Ce que vous ne voulez pas voir dans la trame",
      },
    ],
  },
  {
    type: ServiceType.DEV_SUGGESTION,
    label: "Suggestion de dev",
    shortLabel: "Suggestion",
    description: "Proposer une idée de système, de métier ou d'amélioration.",
    titleLabel: "Titre de la suggestion",
    titlePlaceholder: "Ex. : Sécher le poisson au soleil",
    fields: [
      {
        key: "scope",
        label: "Domaine",
        kind: "choice",
        required: true,
        options: [
          { value: "jeu", label: "En jeu" },
          { value: "site", label: "Site" },
          { value: "discord", label: "Discord" },
        ],
      },
      {
        key: "idea",
        label: "Ton idée",
        kind: "textarea",
        required: true,
        placeholder: "Ce que ça ajoute ou change, comment ça marcherait…",
      },
      {
        key: "why",
        label: "Pourquoi",
        kind: "textarea",
        required: false,
        placeholder: "Problème réglé, intérêt pour le RP…",
      },
      {
        key: "reference",
        label: "Exemple ou référence",
        kind: "text",
        required: false,
        placeholder: "Lien, capture, autre serveur…",
      },
    ],
  },
  {
    type: ServiceType.CUSTOM_ITEM,
    label: "Item custom",
    shortLabel: "Item",
    description: "Demander un objet sur mesure pour ton personnage.",
    titleLabel: "Nom de l'objet",
    titlePlaceholder: "Ex. : Pipe en os gravée",
    fields: [
      {
        key: "character",
        label: "Personnage",
        kind: "text",
        required: true,
        placeholder: "Nom RP du personnage",
        prefill: "characterName",
      },
      {
        key: "itemKind",
        label: "Type d'objet",
        kind: "choice",
        required: true,
        options: [
          { value: "tenue", label: "Tenue / accessoire" },
          { value: "outil", label: "Outil" },
          { value: "arme", label: "Arme" },
          { value: "deco", label: "Décoration" },
          { value: "autre", label: "Autre" },
        ],
      },
      {
        key: "description",
        label: "Description",
        kind: "textarea",
        required: true,
        placeholder: "Apparence, couleurs, matières…",
      },
      {
        key: "usage",
        label: "Usage RP",
        kind: "textarea",
        required: true,
        placeholder: "À quoi il sert, pourquoi ton personnage l'a…",
      },
      {
        key: "reference",
        label: "Référence visuelle",
        kind: "text",
        required: false,
        placeholder: "Lien d'image ou de dessin",
      },
    ],
  },
];

export function serviceModuleFieldName(type: ServiceType): string {
  return `serviceEnabled-${type}`;
}

export function getServiceDefinition(type: ServiceType): ServiceDefinition {
  return serviceDefinitions.find((definition) => definition.type === type) ?? serviceDefinitions[0];
}

export function isServiceType(value: unknown): value is ServiceType {
  return (
    typeof value === "string" && serviceDefinitions.some((definition) => definition.type === value)
  );
}

export function getServiceFieldMaxLength(field: ServiceField): number {
  return field.kind === "textarea" ? SERVICE_TEXTAREA_MAX_LENGTH : SERVICE_TEXT_MAX_LENGTH;
}

export function getPlayerServiceFormFields(definition: ServiceDefinition): ServiceField[] {
  return definition.fields.filter((field) => !field.playerAccess);
}

export const serviceTypeLabels: Record<ServiceType, string> = {
  [ServiceType.MATERIAL_ORDER]: "Commande de matériaux",
  [ServiceType.BUILD_PRINT]: "Print de construction",
  [ServiceType.CUSTOM_TRAME]: "Trame sur mesure",
  [ServiceType.DEV_SUGGESTION]: "Suggestion de dev",
  [ServiceType.CUSTOM_ITEM]: "Item custom",
};

export const serviceTypeShortLabels: Record<ServiceType, string> = {
  [ServiceType.MATERIAL_ORDER]: "Matériaux",
  [ServiceType.BUILD_PRINT]: "Print",
  [ServiceType.CUSTOM_TRAME]: "Trame",
  [ServiceType.DEV_SUGGESTION]: "Suggestion",
  [ServiceType.CUSTOM_ITEM]: "Item",
};

export const serviceStatusLabels: Record<ServiceRequestStatus, string> = {
  [ServiceRequestStatus.PENDING]: "En attente",
  [ServiceRequestStatus.IN_PROGRESS]: "En cours",
  [ServiceRequestStatus.DONE]: "Terminée",
  [ServiceRequestStatus.REFUSED]: "Refusée",
  [ServiceRequestStatus.CANCELLED]: "Annulée",
};

export function serviceStatusBadgeVariant(status: ServiceRequestStatus): BadgeVariant {
  switch (status) {
    case ServiceRequestStatus.PENDING:
      return "default";
    case ServiceRequestStatus.IN_PROGRESS:
      return "inverted";
    case ServiceRequestStatus.DONE:
      return "secondary";
    case ServiceRequestStatus.REFUSED:
      return "destructive";
    case ServiceRequestStatus.CANCELLED:
      return "outline";
  }
}

export const openServiceStatuses: ServiceRequestStatus[] = [
  ServiceRequestStatus.PENDING,
  ServiceRequestStatus.IN_PROGRESS,
];

export const closedServiceStatuses: ServiceRequestStatus[] = [
  ServiceRequestStatus.DONE,
  ServiceRequestStatus.REFUSED,
  ServiceRequestStatus.CANCELLED,
];

export function isServiceRequestClosed(status: ServiceRequestStatus): boolean {
  return closedServiceStatuses.includes(status);
}

/** Réponses du formulaire lues depuis le JSON stocké (valeurs non textuelles ignorées). */
export function readServiceDetails(details: unknown): Record<string, string> {
  if (!details || typeof details !== "object" || Array.isArray(details)) {
    return {};
  }
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(details as Record<string, unknown>)) {
    if (typeof value === "string") {
      result[key] = value;
    }
  }
  return result;
}

export interface ServiceDetailEntry {
  key: string;
  label: string;
  value: string;
}

/** Réponses dans l'ordre du formulaire, valeurs de choix traduites en libellés. */
export function getServiceDetailEntries(
  type: ServiceType,
  details: unknown,
  viewer: "player" | "staff" = "staff"
): ServiceDetailEntry[] {
  const definition = getServiceDefinition(type);
  const values = readServiceDetails(details);
  const entries: ServiceDetailEntry[] = [];

  for (const field of definition.fields) {
    if (viewer === "player" && field.playerAccess === "hidden") continue;
    const raw = values[field.key]?.trim();
    if (!raw) continue;
    const option = field.options?.find((candidate) => candidate.value === raw);
    entries.push({ key: field.key, label: field.label, value: option?.label ?? raw });
  }

  return entries;
}
