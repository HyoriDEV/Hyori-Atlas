import type { ReactNode } from "react";
import { ServiceType } from "@/lib/generated/prisma/enums";
import {
  getServiceDefinition,
  getServiceDetailEntries,
  type ServiceDetailEntry,
} from "@/lib/service-requests";
import { formatDate } from "@/lib/date";
import { cn } from "@/lib/utils";
import { ServiceDetailValue } from "@/components/services/service-detail-value";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

const featuredFields: Record<ServiceType, string[]> = {
  [ServiceType.MATERIAL_ORDER]: ["items", "assignedCounter", "character"],
  [ServiceType.BUILD_PRINT]: ["location", "schematic", "rpJustification"],
  [ServiceType.CUSTOM_TRAME]: ["pitch", "players"],
  [ServiceType.DEV_SUGGESTION]: ["idea", "scope", "reference"],
  [ServiceType.CUSTOM_ITEM]: ["description", "itemKind", "reference"],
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
  const longFieldKeys = new Set(
    getServiceDefinition(type)
      .fields.filter(({ kind }) => kind === "textarea")
      .map(({ key }) => key)
  );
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
    <div className="@container/request-fields flex min-w-0 flex-col gap-4">
      <Card size="sm" className="gap-3">
        <CardHeader>
          <h2 className="font-heading text-base font-semibold">L’essentiel</h2>
        </CardHeader>
        <CardContent>
          {entries.length === 0 ? (
            <p className="text-muted-foreground text-sm">Aucun détail renseigné.</p>
          ) : (
            <ServiceRequestFieldList
              entries={featuredEntries.length ? featuredEntries : otherEntries}
              longFieldKeys={longFieldKeys}
              counterEditor={counterEditor}
            />
          )}
        </CardContent>
      </Card>

      {featuredEntries.length > 0 && otherEntries.length > 0 && (
        <Card size="sm" className="bg-card/50 gap-3">
          <CardHeader>
            <h2 className="font-heading text-sm font-semibold">Compléments</h2>
          </CardHeader>
          <CardContent>
            <ServiceRequestFieldList entries={otherEntries} longFieldKeys={longFieldKeys} />
          </CardContent>
        </Card>
      )}

      <section className="border-border/60 flex flex-col gap-2.5 border-t pt-3">
        <h2 className="font-heading text-sm font-semibold">Suivi de la demande</h2>
        <dl className="grid grid-cols-2 gap-x-3 gap-y-2.5 @2xl/request-fields:grid-cols-4">
          {tracking.map(
            ({ label, value }) =>
              value && (
                <div key={label} className="min-w-0 wrap-anywhere">
                  <dt className="text-muted-foreground text-xs">{label}</dt>
                  <dd className="mt-0.5 text-sm leading-snug">{value}</dd>
                </div>
              )
          )}
        </dl>
      </section>
    </div>
  );
}

function ServiceRequestFieldList({
  entries,
  longFieldKeys,
  counterEditor,
}: {
  entries: ServiceDetailEntry[];
  longFieldKeys: ReadonlySet<string>;
  counterEditor?: ReactNode;
}) {
  return (
    <dl className="grid gap-x-5 gap-y-3.5 @sm/request-fields:grid-cols-2">
      {entries.map(({ key, label, value }) => {
        const isLong = longFieldKeys.has(key);
        const editor = key === "assignedCounter" && counterEditor;
        return (
          <div
            key={key}
            className={cn(
              "flex min-w-0 flex-col gap-0.5",
              (isLong || entries.length === 1) && "@sm/request-fields:col-span-2"
            )}
          >
            <dt
              className={cn(
                "text-muted-foreground text-xs font-medium",
                isLong && "text-foreground text-sm",
                editor && "sr-only"
              )}
            >
              {label}
            </dt>
            <dd
              className={cn(
                "text-sm leading-relaxed wrap-anywhere whitespace-pre-wrap",
                isLong ? "max-w-prose" : "font-medium"
              )}
            >
              {editor || <ServiceDetailValue value={value} linkLabel={referenceLabels[key]} />}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
