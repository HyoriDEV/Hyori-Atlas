import type { Metadata } from "next";

import { requireRole } from "@/lib/dal";
import { staffAssistantItem } from "@/lib/navigation";
import { isAssistantConfigured } from "@/lib/services/staff-assistant-service";
import { Card } from "@/components/ui/card";
import { AssistantChat } from "@/components/staff/assistant/assistant-chat";

export const metadata: Metadata = {
  title: "Assistant staff",
};

export default async function StaffAssistantPage() {
  await requireRole(staffAssistantItem.roles);

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <h1 className="font-heading text-2xl font-semibold">Assistant staff</h1>
      {isAssistantConfigured() ? (
        <AssistantChat />
      ) : (
        <Card className="text-muted-foreground p-6 text-sm">
          <p>
            Assistant non configuré. Ajouter <code>ANTHROPIC_API_KEY</code> dans
            l&apos;environnement du site.
          </p>
        </Card>
      )}
    </div>
  );
}
