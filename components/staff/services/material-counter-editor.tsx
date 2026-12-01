"use client";

import { useId, useState, useTransition, type FormEvent } from "react";
import { toast } from "sonner";

import { assignMaterialCounter } from "@/lib/actions/service-request-actions";
import { materialCounterOptions } from "@/lib/service-requests";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export function MaterialCounterEditor({
  requestId,
  assignedCounter,
}: {
  requestId: string;
  assignedCounter: string | null;
}) {
  const inputId = useId();
  const [counter, setCounter] = useState(assignedCounter);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!counter || counter === assignedCounter || isPending) return;

    startTransition(async () => {
      try {
        const { error } = await assignMaterialCounter(requestId, counter);
        if (error) {
          toast.error(error);
          return;
        }
        toast.success("Comptoir attribué.");
      } catch {
        toast.error("Impossible d’enregistrer le comptoir.");
      }
    });
  }

  return (
    <form className="flex w-full max-w-sm flex-col gap-1.5" onSubmit={handleSubmit}>
      <Label htmlFor={inputId} className="text-muted-foreground text-xs leading-snug font-medium">
        Comptoir attribué
      </Label>
      <div className="flex flex-wrap items-center gap-2">
        <Select
          items={materialCounterOptions}
          value={counter}
          onValueChange={setCounter}
          disabled={isPending}
        >
          <SelectTrigger id={inputId} size="sm" className="min-w-24 flex-1">
            <SelectValue placeholder="À attribuer" />
          </SelectTrigger>
          <SelectContent>
            {materialCounterOptions.map(({ value, label }) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          size="sm"
          variant="outline"
          type="submit"
          className="text-xs/relaxed"
          disabled={!counter || counter === assignedCounter || isPending}
        >
          {isPending ? "Enregistrement…" : "Enregistrer"}
        </Button>
      </div>
    </form>
  );
}
