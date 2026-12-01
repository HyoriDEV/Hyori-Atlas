"use client";

import { useEffect, useId, useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle,
  Hammer,
  Lightbulb,
  Package,
  Scroll,
  Sparkle,
} from "@phosphor-icons/react";
import { toast } from "sonner";

import {
  createServiceRequest,
  createStaffServiceRequest,
} from "@/lib/actions/service-request-actions";
import { ServiceType } from "@/lib/generated/prisma/enums";
import {
  SERVICE_TITLE_MAX_LENGTH,
  getPlayerServiceFormFields,
  getServiceFieldMaxLength,
  serviceDefinitions,
  type ServiceField,
} from "@/lib/service-requests";
import { PlayerSelect, getPlayerRpName, type PlayerOption } from "@/components/player-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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

const steps = [
  { id: "category", label: "Catégorie" },
  { id: "details", label: "Détails" },
] as const;

type Step = (typeof steps)[number]["id"];

interface RequestDraft {
  type: ServiceType;
  title: string;
  values: Record<string, string>;
}

function ServiceFieldInput({
  field,
  value,
  onChange,
  disabled,
}: {
  field: ServiceField;
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
}) {
  const id = useId();
  const options = field.options ?? [];
  const descriptionId = field.help ? `${id}-help` : undefined;
  const textProps = {
    id,
    "aria-describedby": descriptionId,
    value,
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      onChange(event.target.value),
    required: field.required,
    maxLength: getServiceFieldMaxLength(field),
    placeholder: field.placeholder,
    disabled,
  };

  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id} className="text-sm">
        {field.label}
        {!field.required && (
          <span className="text-muted-foreground text-xs font-normal">(facultatif)</span>
        )}
      </Label>
      {field.kind === "choice" ? (
        <Select
          items={options}
          value={value || null}
          onValueChange={(next) => onChange(next ?? "")}
          required={field.required}
          disabled={disabled}
        >
          <SelectTrigger
            id={id}
            aria-describedby={descriptionId}
            className="w-full data-[size=default]:h-11 sm:data-[size=default]:h-9"
          >
            <SelectValue placeholder="Sélectionner une option" />
          </SelectTrigger>
          <SelectContent>
            {options.map((option) => (
              <SelectItem key={option.value} value={option.value} className="min-h-9 text-sm">
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : field.kind === "textarea" ? (
        <Textarea {...textProps} rows={3} className="text-base sm:text-sm md:text-sm" />
      ) : (
        <Input {...textProps} className="h-11 text-base sm:h-9 sm:text-sm" />
      )}
      {field.help && (
        <p id={descriptionId} className="text-muted-foreground text-xs">
          {field.help}
        </p>
      )}
    </div>
  );
}

interface NewServiceRequestDialogProps {
  enabledTypes: ServiceType[];
  characterName?: string | null;
  availablePlayers?: PlayerOption[];
}

export function NewServiceRequestDialog({
  enabledTypes,
  characterName,
  availablePlayers,
}: NewServiceRequestDialogProps) {
  const router = useRouter();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [step, setStep] = useState<Step>("category");
  const [selectedType, setSelectedType] = useState<ServiceType | null>(null);
  const [draft, setDraft] = useState<RequestDraft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const scrollRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const isStaff = availablePlayers !== undefined;
  const selectedPlayer = availablePlayers?.find((player) => player.id === playerId);
  const prefillName = isStaff ? selectedPlayer && getPlayerRpName(selectedPlayer) : characterName;
  const enabledDefinitions = serviceDefinitions.filter(({ type }) => enabledTypes.includes(type));
  const definition = enabledDefinitions.find(({ type }) => type === selectedType);
  const fields = definition ? getPlayerServiceFormFields(definition) : [];
  const currentStep = step === "details" && definition && draft ? "details" : "category";
  const missingRequired =
    !draft?.title.trim() ||
    fields.some((field) => field.required && !draft.values[field.key]?.trim());

  useEffect(() => {
    if (!open) return;
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
    headingRef.current?.focus({ preventScroll: true });
  }, [open, currentStep]);

  function closeDialog() {
    setOpen(false);
    setPlayerId(null);
    setStep("category");
    setSelectedType(null);
    setDraft(null);
    setError(null);
  }

  function goBack() {
    setError(null);
    setStep("category");
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!definition || isPending || (isStaff && !selectedPlayer)) return;
    setError(null);

    if (currentStep === "category") {
      if (draft?.type !== definition.type) {
        const values: Record<string, string> = {};
        for (const field of fields) {
          if (field.prefill === "characterName" && prefillName) {
            values[field.key] = prefillName;
          }
        }
        setDraft({ type: definition.type, title: "", values });
      }
      setStep("details");
      return;
    }

    if (!draft || missingRequired) return;
    startTransition(async () => {
      try {
        const input = {
          type: draft.type,
          title: draft.title,
          details: draft.values,
        };
        const request = selectedPlayer
          ? await createStaffServiceRequest({ ...input, playerId: selectedPlayer.id })
          : await createServiceRequest(input);
        if (request.error !== undefined) {
          setError(request.error);
          setStep("category");
          setSelectedType(null);
          router.refresh();
          return;
        }
        toast.success(isStaff ? "Demande créée." : "Demande envoyée au staff.");
        closeDialog();
        router.push(`/${isStaff ? "staff" : "player"}/services/${request.id}`);
      } catch {
        setError("Impossible de créer la demande. Réessaie dans un instant.");
      }
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (nextOpen) setOpen(true);
        else if (!isPending) closeDialog();
      }}
    >
      <DialogTrigger render={<Button disabled={!enabledDefinitions.length} />}>
        Créer une demande de service
      </DialogTrigger>
      <DialogContent
        showCloseButton={!isPending}
        className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl"
      >
        <form className="flex min-h-0 flex-col" onSubmit={handleSubmit}>
          <DialogHeader className="shrink-0 gap-4 border-b px-4 pt-4 pr-11 pb-3 sm:px-6 sm:pt-5 sm:pr-12">
            <DialogTitle className="text-xl">Créer une demande de service</DialogTitle>
            <DialogDescription className="sr-only">
              {isStaff
                ? "Sélectionne un joueur et un service, puis renseigne les détails de la demande."
                : "Choisis une catégorie de service puis renseigne les détails de ta demande."}
            </DialogDescription>
            <ol className="flex gap-4" aria-label="Étapes de la demande">
              {steps.map(({ id: stepId, label }, index) => {
                const isCurrent = currentStep === stepId;
                const isComplete = currentStep === "details" && stepId === "category";
                return (
                  <li
                    key={stepId}
                    aria-current={isCurrent ? "step" : undefined}
                    className={cn(
                      "flex flex-1 items-center gap-2 border-b-2 pb-2 text-sm font-medium",
                      isCurrent
                        ? "border-primary text-foreground"
                        : "text-muted-foreground border-transparent",
                      isComplete && "border-primary/40"
                    )}
                  >
                    <span
                      className={cn(
                        "bg-muted flex size-5 items-center justify-center rounded-full text-[11px]",
                        isCurrent && "bg-primary text-primary-foreground",
                        isComplete && "bg-primary/10 text-primary"
                      )}
                    >
                      {isComplete ? (
                        <CheckCircle className="size-4" aria-label="Terminée" />
                      ) : (
                        index + 1
                      )}
                    </span>
                    {label}
                  </li>
                );
              })}
            </ol>
          </DialogHeader>

          <div
            ref={scrollRef}
            className="min-h-0 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5"
          >
            <div
              key={currentStep}
              className="animate-in fade-in slide-in-from-bottom-1 flex flex-col gap-4 duration-150 motion-reduce:animate-none"
            >
              {currentStep === "category" && availablePlayers && (
                <div className="flex flex-col gap-1.5">
                  <Label>Joueur</Label>
                  <PlayerSelect
                    players={availablePlayers}
                    value={playerId}
                    onChange={(next) => {
                      setPlayerId(next);
                      setDraft(null);
                      setError(null);
                    }}
                    placeholder="Sélectionner un joueur…"
                    searchPlaceholder="Rechercher par pseudo ou nom RP…"
                  />
                </div>
              )}
              <h2
                id={`${id}-heading`}
                ref={headingRef}
                tabIndex={-1}
                className="font-heading text-base font-semibold outline-none"
              >
                {currentStep === "category" ? "Choisis un service" : definition?.label}
              </h2>
              {currentStep === "category" ? (
                <fieldset
                  aria-labelledby={`${id}-heading`}
                  className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-3"
                >
                  {enabledDefinitions.map((service) => {
                    const isSelected = service.type === selectedType;
                    const Icon = serviceTypeIcons[service.type];
                    return (
                      <label key={service.type} className="relative min-w-0 cursor-pointer">
                        <input
                          type="radio"
                          name={`${id}-category`}
                          value={service.type}
                          checked={isSelected}
                          onChange={() => {
                            setSelectedType(service.type);
                            setError(null);
                          }}
                          className="peer sr-only"
                        />
                        <span
                          className={cn(
                            "peer-focus-visible:ring-ring flex h-full items-start gap-3 rounded-xl border p-3 transition-colors peer-focus-visible:ring-2 sm:p-4",
                            isSelected
                              ? "border-primary bg-primary/5"
                              : "border-border bg-card/60 hover:bg-muted/40"
                          )}
                        >
                          <span
                            className={cn(
                              "bg-muted text-muted-foreground flex size-8 shrink-0 items-center justify-center rounded-lg",
                              isSelected && "bg-primary text-primary-foreground"
                            )}
                          >
                            <Icon className="size-4" aria-hidden="true" />
                          </span>
                          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                            <span className="text-foreground text-sm font-semibold">
                              {service.label}
                            </span>
                            <span className="text-muted-foreground text-xs leading-relaxed">
                              {service.description}
                            </span>
                          </span>
                          <span
                            className="flex size-5 shrink-0 items-center justify-center"
                            aria-hidden="true"
                          >
                            {isSelected && (
                              <CheckCircle className="text-primary size-5" weight="fill" />
                            )}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </fieldset>
              ) : definition && draft ? (
                <>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor={`${id}-title`} className="text-sm">
                      {definition.titleLabel}
                    </Label>
                    <Input
                      id={`${id}-title`}
                      value={draft.title}
                      onChange={(event) => setDraft({ ...draft, title: event.target.value })}
                      maxLength={SERVICE_TITLE_MAX_LENGTH}
                      placeholder={definition.titlePlaceholder}
                      required
                      disabled={isPending}
                      className="h-11 text-base sm:h-9 sm:text-sm"
                    />
                  </div>
                  {fields.map((field) => (
                    <ServiceFieldInput
                      key={field.key}
                      field={field}
                      value={draft.values[field.key] ?? ""}
                      onChange={(value) =>
                        setDraft({ ...draft, values: { ...draft.values, [field.key]: value } })
                      }
                      disabled={isPending}
                    />
                  ))}
                </>
              ) : null}
            </div>
          </div>

          <div className="bg-popover shrink-0 border-t px-4 py-3 sm:px-6 sm:py-4">
            {error && (
              <p role="alert" className="text-destructive mb-3 text-sm">
                {error}
              </p>
            )}
            <DialogFooter className="flex-row justify-between gap-2 sm:justify-end">
              {currentStep === "category" ? (
                <>
                  <Button type="button" variant="outline" onClick={closeDialog}>
                    Annuler
                  </Button>
                  <Button type="submit" disabled={!definition || (isStaff && !selectedPlayer)}>
                    Continuer <ArrowRight />
                  </Button>
                </>
              ) : (
                <>
                  <Button type="button" variant="outline" onClick={goBack} disabled={isPending}>
                    <ArrowLeft /> Retour
                  </Button>
                  <Button type="submit" disabled={missingRequired || isPending}>
                    {isPending ? "Création en cours…" : "Créer la demande"}
                  </Button>
                </>
              )}
            </DialogFooter>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
