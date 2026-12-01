import type { ReactNode } from "react";
import { ServiceType, type ServiceRequestStatus } from "@/lib/generated/prisma/enums";
import {
  getServiceDetailEntries,
  serviceStatusBadgeVariant,
  serviceStatusLabels,
  serviceTypeLabels,
} from "@/lib/service-requests";
import { formatDate } from "@/lib/date";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";

export interface ServiceRequestDetailsProps {
  type: ServiceType;
  status: ServiceRequestStatus;
  details: unknown;
  createdAt: Date;
  closedAt?: Date | null;
  viewer?: "player" | "staff";
  /** Nom du membre du staff qui suit la demande (affiché côté staff seulement). */
  handledByName?: string | null;
  counterEditor?: ReactNode;
  className?: string;
}

/** Récapitulatif d'une demande de service : statut, dates et réponses du formulaire. */
export function ServiceRequestDetails({
  type,
  status,
  details,
  createdAt,
  closedAt,
  viewer = "player",
  handledByName,
  counterEditor,
  className,
}: ServiceRequestDetailsProps) {
  const entries = getServiceDetailEntries(type, details, viewer);
  const visibleEntries = counterEditor
    ? entries.filter(({ key }) => key !== "assignedCounter")
    : entries;
  const showUnassignedCounter =
    type === ServiceType.MATERIAL_ORDER &&
    !counterEditor &&
    !entries.some(({ key }) => key === "assignedCounter");

  return (
    <div className={cn("bg-card flex flex-col gap-4 rounded-xl border p-4", className)}>
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-heading text-sm font-semibold">{serviceTypeLabels[type]}</span>
          <Badge variant={serviceStatusBadgeVariant(status)} className="text-xs">
            {serviceStatusLabels[status]}
          </Badge>
        </div>
        <dl className="text-muted-foreground grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
          <dt>Créée</dt>
          <dd className="text-foreground/85">
            {formatDate(createdAt, { style: "prefix-long", withTime: true })}
          </dd>
          {closedAt && (
            <>
              <dt>Close</dt>
              <dd className="text-foreground/85">
                {formatDate(closedAt, { style: "prefix-long", withTime: true })}
              </dd>
            </>
          )}
          {handledByName !== undefined && (
            <>
              <dt>Suivie par</dt>
              <dd className="text-foreground/85">{handledByName ?? "Personne"}</dd>
            </>
          )}
        </dl>
      </div>

      <div className="flex flex-col gap-3 border-t pt-4">
        {counterEditor}
        {showUnassignedCounter && (
          <div className="flex flex-col gap-1">
            <span className="text-muted-foreground text-[11px] font-medium tracking-wide uppercase">
              Comptoir attribué
            </span>
            <p className="text-muted-foreground text-sm">En attente d’attribution</p>
          </div>
        )}
        {visibleEntries.length === 0 && !counterEditor && !showUnassignedCounter && (
          <p className="text-muted-foreground text-xs">Aucun détail renseigné.</p>
        )}
        {visibleEntries.map((entry) => (
          <div key={entry.key} className="flex flex-col gap-1">
            <span className="text-muted-foreground text-[11px] font-medium tracking-wide uppercase">
              {entry.label}
            </span>
            <p className="text-sm break-words whitespace-pre-wrap">{entry.value}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
