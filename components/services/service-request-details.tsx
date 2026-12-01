import type { ReactNode } from "react";
import { ServiceType } from "@/lib/generated/prisma/enums";
import { getServiceDetailEntries } from "@/lib/service-requests";
import { formatDate } from "@/lib/date";
import { cn } from "@/lib/utils";
import { ServiceDetailValue } from "@/components/services/service-detail-value";
import { Card } from "@/components/ui/card";

const featuredFields: Record<ServiceType, string[]> = {
  [ServiceType.MATERIAL_ORDER]: ["items", "assignedCounter", "character"],
  [ServiceType.BUILD_PRINT]: ["location", "schematic", "rpJustification"],
  [ServiceType.CUSTOM_TRAME]: ["pitch", "players"],
  [ServiceType.DEV_SUGGESTION]: ["idea", "scope", "reference"],
  [ServiceType.CUSTOM_ITEM]: ["description", "itemKind", "reference"],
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
  const otherEntries = entries.filter(({ key }) => !featuredKeys.includes(key));
  const tracking = [
    { label: "Demandeur", value: player },
    { label: "Suivie par", value: handledByName === null ? "Personne" : handledByName },
    {
      label: "Créée",
      value: (
        <time dateTime={createdAt.toISOString()}>
          {formatDate(createdAt, { style: "prefix-long", withTime: true })}
        </time>
      ),
    },
    {
      label: "Close",
      value: closedAt && (
        <time dateTime={closedAt.toISOString()}>
          {formatDate(closedAt, { style: "prefix-long", withTime: true })}
        </time>
      ),
    },
  ];

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <Card size="sm">
        {entries.length === 0 ? (
          <p className="text-muted-foreground text-sm">Aucun détail renseigné.</p>
        ) : (
          <dl className="divide-border/60 divide-y">
            {[...featuredEntries, ...otherEntries].map(({ key, label, value }) => {
              const editor = key === "assignedCounter" && counterEditor;
              return (
                <div key={key} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
                  <dt className={cn("text-sm font-semibold", editor && "sr-only")}>{label}</dt>
                  <dd className="text-foreground/90 max-w-prose text-sm leading-relaxed wrap-anywhere whitespace-pre-wrap">
                    {editor || <ServiceDetailValue value={value} />}
                  </dd>
                </div>
              );
            })}
          </dl>
        )}
      </Card>

      <dl className="flex flex-col gap-1.5 px-1 text-xs leading-relaxed">
        {tracking.map(
          ({ label, value }) =>
            value && (
              <div key={label} className="flex min-w-0 flex-wrap gap-x-2 wrap-anywhere">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="min-w-0">{value}</dd>
              </div>
            )
        )}
      </dl>
    </div>
  );
}
