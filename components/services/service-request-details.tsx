import type { ReactNode } from "react";
import { ServiceType } from "@/lib/generated/prisma/enums";
import { getServiceDetailEntries } from "@/lib/service-requests";
import { formatDate } from "@/lib/date";
import { cn } from "@/lib/utils";
import { ServiceDetailValue } from "@/components/services/service-detail-value";

const featuredFields: Record<ServiceType, string[]> = {
  [ServiceType.MATERIAL_ORDER]: ["items", "assignedCounter"],
  [ServiceType.BUILD_PRINT]: ["location", "schematic"],
  [ServiceType.CUSTOM_TRAME]: ["pitch"],
  [ServiceType.DEV_SUGGESTION]: ["idea"],
  [ServiceType.CUSTOM_ITEM]: ["description", "reference"],
};

const referenceLabels: Record<string, string> = {
  schematic: "Ouvrir le schéma",
  reference: "Ouvrir la référence",
};

export interface ServiceRequestDetailsProps {
  type: ServiceType;
  details: unknown;
  createdAt: Date;
  closedAt?: Date | null;
  viewer?: "player" | "staff";
  player?: ReactNode;
  handledByName?: string | null;
  counterEditor?: ReactNode;
}

/** Récapitulatif d'une demande de service : statut, dates et réponses du formulaire. */
export function ServiceRequestDetails({
  type,
  details,
  createdAt,
  closedAt,
  viewer = "player",
  player,
  handledByName,
  counterEditor,
}: ServiceRequestDetailsProps) {
  const entries = getServiceDetailEntries(type, details, viewer);
  if (
    type === ServiceType.MATERIAL_ORDER &&
    !entries.some(({ key }) => key === "assignedCounter")
  ) {
    entries.push({
      key: "assignedCounter",
      label: "Comptoir attribué",
      value: "En attente d’attribution",
    });
  }
  const featuredKeys = featuredFields[type];
  const featuredEntries = featuredKeys.flatMap((key) =>
    entries.filter((entry) => entry.key === key)
  );
  const orderedEntries = [
    ...featuredEntries,
    ...entries.filter(({ key }) => !featuredKeys.includes(key)),
  ];

  return (
    <div className="flex flex-col gap-5">
      <dl className="text-muted-foreground grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-3 gap-y-1.5 text-sm wrap-anywhere">
        {player && (
          <>
            <dt>Demandeur</dt>
            <dd className="text-foreground">{player}</dd>
          </>
        )}
        <dt>Créée</dt>
        <dd className="text-foreground">
          {formatDate(createdAt, { style: "prefix-long", withTime: true })}
        </dd>
        {closedAt && (
          <>
            <dt>Close</dt>
            <dd className="text-foreground">
              {formatDate(closedAt, { style: "prefix-long", withTime: true })}
            </dd>
          </>
        )}
        {handledByName !== undefined && (
          <>
            <dt>Suivie par</dt>
            <dd className="text-foreground">{handledByName ?? "Personne"}</dd>
          </>
        )}
      </dl>

      <div className="border-border/70 flex flex-col gap-3 border-t pt-4">
        <h2 className="font-heading text-base font-semibold">Contenu de la demande</h2>
        {orderedEntries.length === 0 ? (
          <p className="text-muted-foreground text-sm">Aucun détail renseigné.</p>
        ) : (
          <dl className="divide-border/60 divide-y">
            {orderedEntries.map(({ key, label, value }) =>
              key === "assignedCounter" && counterEditor ? (
                <div key={key} className="py-3 first:pt-0">
                  <dt className="sr-only">{label}</dt>
                  <dd>{counterEditor}</dd>
                </div>
              ) : (
                <div key={key} className="flex flex-col gap-1 py-3 first:pt-0">
                  <dt
                    className={cn(
                      "text-sm font-medium",
                      !featuredKeys.includes(key) && "text-muted-foreground"
                    )}
                  >
                    {label}
                  </dt>
                  <dd className="text-sm leading-relaxed wrap-anywhere whitespace-pre-wrap">
                    <ServiceDetailValue value={value} linkLabel={referenceLabels[key]} />
                  </dd>
                </div>
              )
            )}
          </dl>
        )}
      </div>
    </div>
  );
}
