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

export const serviceDefinitions: ServiceDefinition[] = [
  {
    type: ServiceType.MATERIAL_ORDER,
    label: "Commande de matériaux",
    shortLabel: "Matériaux",
    description: "Commander des matériaux au port ou à la banque.",
    titleLabel: "Objet de la commande",
    titlePlaceholder: "Ex. : Bois et pierre pour l'atelier",
    fields: [
      {
        key: "counter",
        label: "Comptoir",
        kind: "choice",
        required: true,
        options: [
          { value: "port", label: "Port" },
          { value: "banque", label: "Banque" },
        ],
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
        placeholder: "Ex. : 3 pièces d'argent, payées au retrait",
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
        placeholder: "Ex. : 4 étapes, une par soir de RP",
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
];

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

export const serviceTypeLabels: Record<ServiceType, string> = {
  [ServiceType.MATERIAL_ORDER]: "Commande de matériaux",
  [ServiceType.BUILD_PRINT]: "Print de construction",
  [ServiceType.CUSTOM_TRAME]: "Trame sur mesure",
};

export const serviceTypeShortLabels: Record<ServiceType, string> = {
  [ServiceType.MATERIAL_ORDER]: "Matériaux",
  [ServiceType.BUILD_PRINT]: "Print",
  [ServiceType.CUSTOM_TRAME]: "Trame",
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
  details: unknown
): ServiceDetailEntry[] {
  const definition = getServiceDefinition(type);
  const values = readServiceDetails(details);
  const entries: ServiceDetailEntry[] = [];

  for (const field of definition.fields) {
    const raw = values[field.key]?.trim();
    if (!raw) continue;
    const option = field.options?.find((candidate) => candidate.value === raw);
    entries.push({ key: field.key, label: field.label, value: option?.label ?? raw });
  }

  return entries;
}
