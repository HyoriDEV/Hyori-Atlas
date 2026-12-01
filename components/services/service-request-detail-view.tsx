import type { ReactNode } from "react";

import type { ServiceRequestStatus, ServiceType } from "@/lib/generated/prisma/enums";
import {
  serviceStatusBadgeVariant,
  serviceStatusLabels,
  serviceTypeLabels,
} from "@/lib/service-requests";
import { Badge } from "@/components/ui/badge";
import { ServiceRequestDetailsSheet } from "@/components/services/service-request-details-sheet";

export function ServiceRequestDetailView({
  title,
  type,
  status,
  backLink,
  actions,
  details,
  children,
}: {
  title: string;
  type: ServiceType;
  status: ServiceRequestStatus;
  backLink: ReactNode;
  actions?: ReactNode;
  details: ReactNode;
  children: ReactNode;
}) {
  const summary = (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="text-muted-foreground text-xs font-medium">{serviceTypeLabels[type]}</span>
      <Badge variant={serviceStatusBadgeVariant(status)} className="ml-auto text-xs">
        {serviceStatusLabels[status]}
      </Badge>
    </div>
  );

  return (
    <div className="@container/service-detail flex h-full min-h-0 flex-1 flex-col gap-3 sm:gap-4">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        {backLink}
        <div className="flex flex-wrap items-center justify-end gap-2">
          <div className="@3xl/service-detail:hidden">
            <ServiceRequestDetailsSheet title={title} summary={summary}>
              {details}
            </ServiceRequestDetailsSheet>
          </div>
          {actions}
        </div>
      </div>

      <header className="flex min-w-0 shrink-0 flex-col gap-1.5 @3xl/service-detail:hidden">
        <h1 className="font-heading line-clamp-2 text-base leading-snug font-semibold wrap-anywhere sm:text-lg">
          {title}
        </h1>
        {summary}
      </header>

      <div className="grid min-h-0 flex-1 gap-6 @3xl/service-detail:grid-cols-2">
        <section
          aria-labelledby="service-request-title"
          className="bg-card border-border hidden min-h-0 min-w-0 flex-col overflow-hidden rounded-xl border @3xl/service-detail:flex"
        >
          <header className="flex shrink-0 flex-col gap-2 px-5 pt-5 pb-3 @5xl/service-detail:px-7">
            {summary}
            <h1
              id="service-request-title"
              className="font-heading text-xl leading-tight font-medium wrap-anywhere @5xl/service-detail:text-2xl"
            >
              {title}
            </h1>
          </header>
          {details}
        </section>

        <section aria-label="Conversation" className="flex min-h-0 min-w-0 flex-col">
          {children}
        </section>
      </div>
    </div>
  );
}
