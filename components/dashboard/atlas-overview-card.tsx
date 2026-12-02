import type { ReactNode } from "react";

import { Card } from "@/components/ui/card";

export function AtlasOverviewCard({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card role="region" aria-label={title} size="sm" className="min-w-0 gap-2.5 px-4 py-3">
      <div className="flex min-h-7 items-center justify-between gap-2">
        <h2 className="text-muted-foreground font-sans text-xs font-semibold tracking-wide uppercase">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </Card>
  );
}
