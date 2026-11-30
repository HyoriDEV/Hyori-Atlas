"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import {
  FloppyDisk,
  Scroll,
  Wrench,
  UserCheck,
  IdentificationCard,
  CalendarBlank,
  Storefront,
} from "@phosphor-icons/react";

import {
  DEFAULT_DISCORD_TEMPLATES,
  type DiscordTemplateId,
} from "@/lib/discord-template-constants";
import {
  saveDiscordTemplatesAction,
  type DiscordTemplateInput,
} from "@/lib/actions/settings-actions";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";

export interface DiscordTemplateData {
  id: string;
  enabled: boolean;
  channelId?: string | null;
  roleId?: string | null;
}

interface DiscordSettingsTabProps {
  initialTemplates?: DiscordTemplateData[];
}

const TEMPLATE_ICONS: Record<DiscordTemplateId, React.ElementType> = {
  TICKET_RP_CREATED: Scroll,
  TICKET_TECH_CREATED: Wrench,
  SERVICE_CREATED: Storefront,
  WAITLIST_REGISTRATION: UserCheck,
  CHARACTER_SHEET_SUBMITTED: IdentificationCard,
  INTERVIEW_SLOT_BOOKED: CalendarBlank,
};

const ADMISSION_TEMPLATE_IDS: DiscordTemplateId[] = [
  "WAITLIST_REGISTRATION",
  "CHARACTER_SHEET_SUBMITTED",
  "INTERVIEW_SLOT_BOOKED",
];

const TICKET_TEMPLATE_IDS: DiscordTemplateId[] = [
  "TICKET_RP_CREATED",
  "TICKET_TECH_CREATED",
  "SERVICE_CREATED",
];

export function DiscordSettingsTab({ initialTemplates = [] }: DiscordSettingsTabProps) {
  // Déterminer l'ID du salon unique #admissions à partir des templates existants
  const findInitialAdmissionsChannel = () => {
    for (const id of ADMISSION_TEMPLATE_IDS) {
      const match = initialTemplates.find((t) => t.id === id);
      if (match?.channelId?.trim()) {
        return match.channelId.trim();
      }
    }
    return "";
  };

  const initialAdmissionsChannel = findInitialAdmissionsChannel();

  const initialMap: Record<string, DiscordTemplateInput> = {};
  for (const key of Object.keys(DEFAULT_DISCORD_TEMPLATES)) {
    const existing = initialTemplates.find((t) => t.id === key);
    const isAdmission = ADMISSION_TEMPLATE_IDS.includes(key as DiscordTemplateId);
    initialMap[key] = {
      id: key,
      enabled: existing ? existing.enabled : true,
      channelId: isAdmission ? initialAdmissionsChannel : (existing?.channelId?.trim() ?? ""),
      roleId: existing?.roleId?.trim() ?? "",
    };
  }

  const [templates, setTemplates] = useState<Record<string, DiscordTemplateInput>>(initialMap);
  const [admissionsChannelId, setAdmissionsChannelId] = useState<string>(initialAdmissionsChannel);
  const [isPending, startTransition] = useTransition();

  const handleFieldChange = (
    templateId: string,
    field: keyof DiscordTemplateInput,
    value: string | boolean
  ) => {
    setTemplates((prev) => ({
      ...prev,
      [templateId]: {
        ...prev[templateId],
        [field]: value,
      },
    }));
  };

  const handleAdmissionsChannelChange = (newChannelId: string) => {
    setAdmissionsChannelId(newChannelId);
    setTemplates((prev) => {
      const updated = { ...prev };
      for (const id of ADMISSION_TEMPLATE_IDS) {
        if (updated[id]) {
          updated[id] = {
            ...updated[id],
            channelId: newChannelId,
          };
        }
      }
      return updated;
    });
  };

  const handleSave = () => {
    startTransition(async () => {
      try {
        const payload = Object.values(templates).map((t) => {
          if (ADMISSION_TEMPLATE_IDS.includes(t.id as DiscordTemplateId)) {
            return {
              ...t,
              channelId: admissionsChannelId.trim() || null,
            };
          }
          return t;
        });

        const res = await saveDiscordTemplatesAction(payload);
        if (res.success) {
          toast.success("Paramètres des salons et alertes Discord enregistrés avec succès.");
        } else {
          toast.error(res.error || "Erreur lors de l'enregistrement de la configuration.");
        }
      } catch {
        toast.error("Erreur inattendue lors de la sauvegarde.");
      }
    });
  };

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        handleSave();
      }}
    >
      {[
        { title: "Tickets et services", ids: TICKET_TEMPLATE_IDS, shared: false },
        { title: "Admissions", ids: ADMISSION_TEMPLATE_IDS, shared: true },
      ].map(({ title, ids, shared }) => (
        <Card key={title} className="gap-0 p-0">
          <div className="bg-muted/25 border-b px-4 py-4 sm:px-5">
            <h3 className="font-heading text-lg font-semibold">{title}</h3>
            <p className="text-muted-foreground mt-1 text-xs">
              {shared
                ? "Les trois étapes d’admission utilisent le même salon."
                : "Chaque type de demande peut notifier un salon différent."}
            </p>
            {shared && (
              <label className="mt-4 grid max-w-sm gap-1.5 text-sm font-medium">
                Identifiant du salon #admissions
                <Input
                  value={admissionsChannelId}
                  onChange={(event) => handleAdmissionsChannelChange(event.target.value)}
                  placeholder="Identifiant Discord"
                />
              </label>
            )}
          </div>
          <div className="divide-y">
            {ids.map((id) => {
              const definition = DEFAULT_DISCORD_TEMPLATES[id];
              const template = templates[id];
              const Icon = TEMPLATE_ICONS[id];
              return (
                <div key={id} className="space-y-3 px-4 py-4 sm:px-5">
                  <div className="flex items-start gap-3">
                    <Icon aria-hidden className="text-primary mt-0.5 size-5 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <label htmlFor={id} className="cursor-pointer text-sm font-semibold">
                        {definition.label}
                      </label>
                      <p className="text-muted-foreground mt-0.5 text-xs leading-relaxed">
                        {definition.description}
                      </p>
                    </div>
                    <Switch
                      id={id}
                      checked={template.enabled}
                      onCheckedChange={(enabled) => handleFieldChange(id, "enabled", enabled)}
                    />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2 sm:pl-8">
                    {!shared && (
                      <label className="grid gap-1.5 text-xs font-medium">
                        Identifiant du salon
                        <Input
                          value={template.channelId || ""}
                          onChange={(event) =>
                            handleFieldChange(id, "channelId", event.target.value)
                          }
                          disabled={!template.enabled}
                          placeholder={definition.channelDefaultName}
                        />
                      </label>
                    )}
                    <label className="grid gap-1.5 text-xs font-medium">
                      Identifiant du rôle à mentionner (facultatif)
                      <Input
                        value={template.roleId || ""}
                        onChange={(event) => handleFieldChange(id, "roleId", event.target.value)}
                        disabled={!template.enabled}
                        placeholder="Identifiant Discord"
                      />
                    </label>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      ))}
      <div className="bg-background/95 sticky bottom-0 flex justify-end border-t py-3 backdrop-blur">
        <Button type="submit" disabled={isPending}>
          <FloppyDisk />
          {isPending ? "Enregistrement…" : "Enregistrer les notifications"}
        </Button>
      </div>
    </form>
  );
}
