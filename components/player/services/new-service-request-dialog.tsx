"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle, Hammer, Lightbulb, Package, Scroll, Sparkle } from "@phosphor-icons/react";
import { toast } from "sonner";

import { createServiceRequest } from "@/lib/actions/service-request-actions";
import { ServiceType } from "@/lib/generated/prisma/enums";
import {
  SERVICE_TITLE_MAX_LENGTH,
  getServiceFieldMaxLength,
  serviceDefinitions,
  type ServiceDefinition,
} from "@/lib/service-requests";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

const serviceTypeIcons: Record<ServiceType, typeof Package> = {
  [ServiceType.MATERIAL_ORDER]: Package,
  [ServiceType.BUILD_PRINT]: Hammer,
  [ServiceType.CUSTOM_TRAME]: Scroll,
  [ServiceType.DEV_SUGGESTION]: Lightbulb,
  [ServiceType.CUSTOM_ITEM]: Sparkle,
};

function StepNumber({ value }: { value: number }) {
  return (
    <span className="bg-primary text-primary-foreground flex size-5 items-center justify-center rounded-full text-[11px] font-bold">
      {value}
    </span>
  );
}

function buildInitialValues(
  definition: ServiceDefinition | undefined,
  characterName?: string | null
): Record<string, string> {
  const values: Record<string, string> = {};
  if (!definition) return values;
  for (const field of definition.fields) {
    if (field.prefill === "characterName" && characterName) {
      values[field.key] = characterName;
    }
  }
  return values;
}

interface NewServiceRequestDialogProps {
  enabledTypes: ServiceType[];
  characterName?: string | null;
}

export function NewServiceRequestDialog({
  enabledTypes,
  characterName,
}: NewServiceRequestDialogProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [selectedType, setSelectedType] = useState<ServiceType | null>(null);
  const [title, setTitle] = useState("");
  const [values, setValues] = useState<Record<string, string>>({});
  const [isPending, startTransition] = useTransition();

  const enabledDefinitions = serviceDefinitions.filter(({ type }) => enabledTypes.includes(type));
  const definition = enabledDefinitions.find(({ type }) => type === selectedType);

  function resetForm() {
    setSelectedType(null);
    setTitle("");
    setValues({});
  }

  function handleSelectType(type: ServiceType) {
    if (type === selectedType) return;
    setSelectedType(type);
    setValues(
      buildInitialValues(
        enabledDefinitions.find((candidate) => candidate.type === type),
        characterName
      )
    );
  }

  function setFieldValue(key: string, value: string) {
    setValues((previous) => ({ ...previous, [key]: value }));
  }

  const missingRequired =
    !definition ||
    !title.trim() ||
    definition.fields.some((field) => field.required && !values[field.key]?.trim());

  function handleSubmit() {
    if (!definition || missingRequired) return;
    startTransition(async () => {
      try {
        const request = await createServiceRequest({
          type: definition.type,
          title,
          details: values,
        });
        if (request.error !== undefined) {
          toast.error(request.error);
          resetForm();
          setOpen(false);
          router.refresh();
          return;
        }
        toast.success("Demande envoyée au staff.");
        resetForm();
        setOpen(false);
        router.push(`/player/services/${request.id}`);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Une erreur est survenue.");
      }
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (!nextOpen) resetForm();
      }}
    >
      <DialogTrigger render={<Button />}>Nouvelle demande</DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl sm:p-6">
        <DialogHeader className="gap-1.5 pb-2">
          <DialogTitle className="text-xl">Nouvelle demande de service</DialogTitle>
          <DialogDescription className="text-sm">
            Choisis le service, puis remplis le formulaire. Le staff te répond sur la page de la
            demande.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-6 py-2">
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <StepNumber value={1} />
              <Label className="text-sm font-semibold">Choisis le service</Label>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
              {enabledDefinitions.map((service) => {
                const isSelected = service.type === selectedType;
                const Icon = serviceTypeIcons[service.type];

                return (
                  <button
                    key={service.type}
                    type="button"
                    onClick={() => handleSelectType(service.type)}
                    disabled={isPending}
                    className={cn(
                      "flex flex-col items-start gap-2 rounded-xl border p-4 text-left transition-all",
                      isSelected
                        ? "border-primary bg-primary/5 ring-primary shadow-xs ring-1"
                        : "border-border/80 bg-card/60 hover:border-border hover:bg-muted/30"
                    )}
                  >
                    <div className="flex w-full items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div
                          className={cn(
                            "flex size-8 shrink-0 items-center justify-center rounded-lg",
                            isSelected
                              ? "bg-primary text-primary-foreground"
                              : "bg-muted text-muted-foreground"
                          )}
                        >
                          <Icon className="size-4" />
                        </div>
                        <span className="font-heading text-foreground font-semibold">
                          {service.label}
                        </span>
                      </div>
                      {isSelected && (
                        <CheckCircle className="text-primary size-5 shrink-0" weight="fill" />
                      )}
                    </div>
                    <p className="text-muted-foreground text-xs leading-relaxed">
                      {service.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {definition && (
            <div className="animate-in fade-in slide-in-from-top-2 flex flex-col gap-4 border-t pt-5 duration-200">
              <div className="flex items-center gap-2">
                <StepNumber value={2} />
                <Label className="text-sm font-semibold">Détails de ta demande</Label>
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="service-title" className="text-xs font-medium">
                    {definition.titleLabel}
                  </Label>
                  <span className="text-muted-foreground text-[10px]">
                    {title.length}/{SERVICE_TITLE_MAX_LENGTH}
                  </span>
                </div>
                <Input
                  id="service-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  maxLength={SERVICE_TITLE_MAX_LENGTH}
                  placeholder={definition.titlePlaceholder}
                  disabled={isPending}
                />
              </div>

              {definition.fields.map((field) => {
                const inputId = `service-field-${field.key}`;
                const value = values[field.key] ?? "";
                const maxLength = getServiceFieldMaxLength(field);

                return (
                  <div key={field.key} className="flex flex-col gap-1.5">
                    <Label htmlFor={inputId} className="text-xs font-medium">
                      {field.label}
                      {!field.required && (
                        <span className="text-muted-foreground font-normal">(facultatif)</span>
                      )}
                    </Label>

                    {field.kind === "choice" ? (
                      <div id={inputId} className="grid grid-cols-2 gap-3">
                        {(field.options ?? []).map((option) => {
                          const isChosen = value === option.value;
                          return (
                            <button
                              key={option.value}
                              type="button"
                              onClick={() => setFieldValue(field.key, option.value)}
                              disabled={isPending}
                              className={cn(
                                "flex items-center justify-between rounded-lg border p-3 text-left text-sm font-semibold transition-all",
                                isChosen
                                  ? "border-primary bg-primary/5 ring-primary shadow-2xs ring-1"
                                  : "border-border/70 bg-card hover:bg-muted/40"
                              )}
                            >
                              {option.label}
                              {isChosen && (
                                <CheckCircle className="text-primary size-4" weight="fill" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    ) : field.kind === "textarea" ? (
                      <Textarea
                        id={inputId}
                        rows={4}
                        value={value}
                        onChange={(e) => setFieldValue(field.key, e.target.value)}
                        maxLength={maxLength}
                        placeholder={field.placeholder}
                        disabled={isPending}
                      />
                    ) : (
                      <Input
                        id={inputId}
                        value={value}
                        onChange={(e) => setFieldValue(field.key, e.target.value)}
                        maxLength={maxLength}
                        placeholder={field.placeholder}
                        disabled={isPending}
                      />
                    )}

                    {field.help && (
                      <p className="text-muted-foreground text-[11px]">{field.help}</p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <DialogFooter className="border-t pt-4">
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              resetForm();
              setOpen(false);
            }}
            disabled={isPending}
          >
            Annuler
          </Button>
          <Button
            type="button"
            onClick={handleSubmit}
            disabled={missingRequired || isPending}
            className="gap-2"
          >
            {isPending ? "Envoi en cours..." : "Envoyer la demande"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
