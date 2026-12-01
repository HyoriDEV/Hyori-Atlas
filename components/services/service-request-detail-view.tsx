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
  const badges = (
    <div className="flex flex-wrap items-center gap-2">
      <Badge variant="outline" className="text-xs">
        {serviceTypeLabels[type]}
      </Badge>
      <Badge variant={serviceStatusBadgeVariant(status)} className="text-xs">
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
            <ServiceRequestDetailsSheet title={title} badges={badges}>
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
        {badges}
      </header>

      <div className="grid min-h-0 flex-1 gap-6 @3xl/service-detail:grid-cols-2">
        <section
          aria-labelledby="service-request-title"
          className="border-border/70 hidden min-h-0 min-w-0 flex-col gap-5 overflow-y-auto border-r pr-5 @3xl/service-detail:flex"
        >
          <header className="flex flex-col gap-2.5">
            <h1
              id="service-request-title"
              className="font-heading text-xl leading-snug font-semibold wrap-anywhere xl:text-2xl"
            >
              {title}
            </h1>
            {badges}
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
