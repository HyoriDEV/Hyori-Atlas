import type { ReactNode } from "react";
import { ServiceType } from "@/lib/generated/prisma/enums";
import { getServiceDetailEntries, type ServiceDetailEntry } from "@/lib/service-requests";
import { formatDate } from "@/lib/date";
import { cn } from "@/lib/utils";
import { ServiceDetailValue } from "@/components/services/service-detail-value";

const contentFields: Record<
  ServiceType,
  { primary: string; secondary?: string; context: string[] }
> = {
  [ServiceType.MATERIAL_ORDER]: { primary: "items", context: ["character"] },
  [ServiceType.BUILD_PRINT]: {
    primary: "rpJustification",
    context: ["location", "schematic"],
  },
  [ServiceType.CUSTOM_TRAME]: {
    primary: "pitch",
    secondary: "players",
    context: ["tone", "availability"],
  },
  [ServiceType.DEV_SUGGESTION]: { primary: "idea", context: ["scope", "reference"] },
  [ServiceType.CUSTOM_ITEM]: {
    primary: "description",
    secondary: "usage",
    context: ["character", "itemKind", "reference"],
  },
};

const orderTrackingFields = ["assignedCounter", "counter", "payment"];
const fieldLabelClass = "font-chapter-sans text-muted-foreground text-xs leading-relaxed";

function WrittenAnswer({ entry }: { entry: ServiceDetailEntry }) {
  const lines = entry.value.split(/\r?\n/).filter((line) => line.trim());
  const isList = (entry.key === "items" || entry.key === "players") && lines.length > 1;

  return (
    <section className="min-w-0">
      <h2 className={fieldLabelClass}>{entry.label}</h2>
      <div className="mt-2 max-w-[65ch] text-[0.9375rem] leading-[1.7] wrap-anywhere">
        {isList ? (
          <ul className="border-border/60 divide-border/60 divide-y border-y">
            {lines.map((line, index) => (
              <li key={index} className="py-1.5 whitespace-pre-wrap">
                <ServiceDetailValue value={line} />
              </li>
            ))}
          </ul>
        ) : (
          <div className="space-y-3">
            {entry.value.split(/\r?\n(?:[^\S\r\n]*\r?\n)+/).map((paragraph, index) => (
              <p key={index} className="whitespace-pre-wrap">
                <ServiceDetailValue value={paragraph} />
              </p>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

export interface ServiceRequestDetailsProps {
  type: ServiceType;
  details: unknown;
  createdAt: Date;
  closedAt?: Date | null;
  viewer?: "player" | "staff";
  player?: ReactNode;
  handledBy?: ReactNode;
  counterEditor?: ReactNode;
}

export function ServiceRequestDetails({
  type,
  details,
  createdAt,
  closedAt,
  viewer = "player",
  player,
  handledBy,
  counterEditor,
}: ServiceRequestDetailsProps) {
  const entries = getServiceDetailEntries(type, details, viewer);
  const { primary, secondary, context } = contentFields[type];
  const primaryEntry = entries.find(({ key }) => key === primary);
  const secondaryEntry = entries.find(({ key }) => key === secondary);
  const contextEntries = entries.filter(({ key }) => context.includes(key));
  const supportingEntries = entries.filter(
    ({ key }) =>
      key !== primary &&
      key !== secondary &&
      !context.includes(key) &&
      !orderTrackingFields.includes(key)
  );
  const hasContent =
    primaryEntry || secondaryEntry || contextEntries.length > 0 || supportingEntries.length > 0;
  const counterEntry =
    type === ServiceType.MATERIAL_ORDER
      ? (entries.find(({ key }) => key === "assignedCounter") ?? {
          key: "assignedCounter",
          label: "Comptoir attribué",
          value: "En attente d’attribution",
        })
      : undefined;
  const tracking = [
    { label: "Demandeur", value: player },
    { label: "Suivie par", value: handledBy === null ? "Personne" : handledBy },
    ...[
      { label: "Créée", date: createdAt },
      { label: "Close", date: closedAt },
    ].map(({ label, date }) => ({
      label,
      value: date && (
        <time dateTime={date.toISOString()}>
          {formatDate(date, { style: "compact", withTime: true })}
        </time>
      ),
    })),
    ...entries
      .filter(({ key }) => key !== "assignedCounter" && orderTrackingFields.includes(key))
      .map(({ label, value }) => ({ label, value: <ServiceDetailValue value={value} /> })),
  ].filter(({ value }) => value);

  const writtenAnswers = [primaryEntry, secondaryEntry, ...supportingEntries].filter(
    (entry): entry is ServiceDetailEntry => Boolean(entry)
  );

  return (
    <div className="@container/service-fields flex min-h-0 flex-1 flex-col">
      <div
        role="region"
        aria-label="Détails de la demande"
        tabIndex={0}
        className="focus-visible:ring-ring min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-4 pb-6 focus-visible:ring-2 focus-visible:ring-inset @sm/service-fields:px-7"
      >
        <div className="flex flex-col gap-7">
          {writtenAnswers.map((entry) => (
            <WrittenAnswer key={entry.key} entry={entry} />
          ))}
          {contextEntries.length > 0 && (
            <dl className="border-border/70 divide-border/50 divide-y border-y">
              {contextEntries.map(({ key, label, value }) => (
                <div
                  key={key}
                  className="grid items-baseline gap-1 py-3 @sm/service-fields:grid-cols-[8rem_minmax(0,1fr)] @sm/service-fields:gap-4"
                >
                  <dt className={fieldLabelClass}>{label}</dt>
                  <dd className="text-sm leading-relaxed wrap-anywhere whitespace-pre-wrap">
                    <ServiceDetailValue value={value} />
                  </dd>
                </div>
              ))}
            </dl>
          )}
          {!hasContent && <p className="text-muted-foreground text-sm">Aucun d�tail renseign�.</p>}
        </div>
      </div>
      <footer
        aria-label="Suivi de la demande"
        tabIndex={0}
        className="border-border/60 bg-muted/15 text-muted-foreground focus-visible:ring-ring max-h-[45%] shrink-0 overflow-y-auto overscroll-contain border-t px-5 py-2.5 focus-visible:ring-2 focus-visible:ring-inset @sm/service-fields:px-7"
      >
        {counterEntry && (
          <div className="border-border mb-3 border-b pb-3">
            {counterEditor || (
              <dl>
                <dt className="font-chapter-sans text-[11px] leading-snug">{counterEntry.label}</dt>
                <dd className="mt-0.5 text-xs">
                  <ServiceDetailValue value={counterEntry.value} />
                </dd>
              </dl>
            )}
          </div>
        )}
        <dl
          className={cn(
            "grid gap-y-2",
            viewer === "staff"
              ? "grid-cols-2 gap-x-3 @xs/service-fields:grid-cols-4"
              : "gap-x-5 @xs/service-fields:grid-cols-2 @lg/service-fields:grid-cols-3"
          )}
        >
          {tracking.map(({ label, value }) => (
            <div key={label} className="min-w-0">
              <dt className="font-chapter-sans text-[11px] leading-snug">{label}</dt>
              <dd className="mt-0.5 text-xs leading-4 wrap-anywhere whitespace-pre-wrap">
                {value}
              </dd>
            </div>
          ))}
        </dl>
      </footer>
    </div>
  );
}
