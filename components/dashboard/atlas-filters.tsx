"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { MagnifyingGlass, X } from "@phosphor-icons/react";

import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CharacterSheetStatus, RegistrationStatus } from "@/lib/generated/prisma/enums";
import { characterSheetStatusLabels, registrationStatusLabels } from "@/lib/navigation";
import { ResetSortButton } from "@/components/dashboard/waitlist-sort-controls";
import { setClientPagePref } from "@/lib/table-preferences";

const ALL_VALUE = "ALL";
const QUERY_DEBOUNCE_MS = 400;

const statusItems = [
  { value: ALL_VALUE, label: "Tous les statuts" },
  {
    value: RegistrationStatus.WHITELISTED,
    label: registrationStatusLabels[RegistrationStatus.WHITELISTED],
  },
  {
    value: RegistrationStatus.NEW,
    label: registrationStatusLabels[RegistrationStatus.NEW],
  },
  {
    value: RegistrationStatus.WAITLIST,
    label: registrationStatusLabels[RegistrationStatus.WAITLIST],
  },
  {
    value: RegistrationStatus.WHITELIST_IN_PROGRESS,
    label: registrationStatusLabels[RegistrationStatus.WHITELIST_IN_PROGRESS],
  },
];

const sheetStatusItems = [
  { value: ALL_VALUE, label: "Toutes les fiches" },
  {
    value: CharacterSheetStatus.PENDING_STAFF,
    label: characterSheetStatusLabels[CharacterSheetStatus.PENDING_STAFF],
  },
  {
    value: CharacterSheetStatus.PENDING_PLAYER,
    label: characterSheetStatusLabels[CharacterSheetStatus.PENDING_PLAYER],
  },
  {
    value: CharacterSheetStatus.DRAFT,
    label: characterSheetStatusLabels[CharacterSheetStatus.DRAFT],
  },
  {
    value: CharacterSheetStatus.VALIDATED,
    label: characterSheetStatusLabels[CharacterSheetStatus.VALIDATED],
  },
  { value: "NONE", label: "Sans fiche" },
];

export function AtlasFilters({
  query,
  status,
  sheetStatus,
  hasActiveSort,
}: {
  query: string;
  status?: string;
  sheetStatus?: string;
  hasActiveSort?: boolean;
}) {
  return (
    <AtlasFilterToolbar
      query={query}
      hasActiveSort={hasActiveSort}
      filters={[
        { name: "status", value: status, label: "Statut d'inscription", items: statusItems },
        {
          name: "sheetStatus",
          value: sheetStatus,
          label: "Statut fiche RP",
          items: sheetStatusItems,
        },
      ]}
    />
  );
}

export function AtlasFilterToolbar({
  query,
  hasActiveSort,
  filters,
}: {
  query: string;
  hasActiveSort?: boolean;
  filters: {
    name: string;
    value?: string;
    label: string;
    items: { value: string; label: string }[];
  }[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [prevQuery, setPrevQuery] = useState(query);
  const [queryInput, setQueryInput] = useState(query);
  const [lastDispatchedQuery, setLastDispatchedQuery] = useState(query);
  const [, startTransition] = useTransition();
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  if (prevQuery !== query) {
    setPrevQuery(query);
    // Only synchronize local input if the query changed from an external source
    // (e.g. navigation, back/forward button). Do not overwrite active user typing.
    if (query !== lastDispatchedQuery) {
      setQueryInput(query);
      setLastDispatchedQuery(query);
    }
  }

  function updateParams(next: Record<string, string>) {
    const params = new URLSearchParams(searchParams.toString());
    const prefsToUpdate: Record<string, string | undefined> = {};

    for (const [key, value] of Object.entries(next)) {
      if (value && value !== ALL_VALUE) {
        params.set(key, value);
        if (key !== "q") {
          prefsToUpdate[key] = value;
        }
      } else {
        params.delete(key);
        if (key !== "q") {
          prefsToUpdate[key] = undefined;
        }
      }
    }

    if (Object.keys(prefsToUpdate).length > 0) {
      setClientPagePref(pathname, prefsToUpdate);
    }

    params.set("page", "1");
    startTransition(() => {
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    });
  }

  function handleQueryChange(value: string) {
    setQueryInput(value);
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }
    debounceRef.current = setTimeout(() => {
      const trimmed = value.trim();
      setLastDispatchedQuery(trimmed);
      updateParams({ q: trimmed });
    }, QUERY_DEBOUNCE_MS);
  }

  function handleClearQuery() {
    setQueryInput("");
    setLastDispatchedQuery("");
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }
    updateParams({ q: "" });
  }

  useEffect(() => {
    return () => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }
    };
  }, []);

  return (
    <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
      {hasActiveSort ? <ResetSortButton /> : null}

      <div className="relative w-full sm:w-auto">
        <MagnifyingGlass className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
        <Input
          value={queryInput}
          onChange={(event) => handleQueryChange(event.target.value)}
          placeholder="Rechercher par pseudo ou nom RP..."
          className="w-full pr-8 pl-8 sm:w-80"
        />
        {queryInput ? (
          <button
            type="button"
            onClick={handleClearQuery}
            className="text-muted-foreground hover:text-foreground absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer p-0.5"
            title="Effacer la recherche"
          >
            <X className="size-3.5" />
          </button>
        ) : null}
      </div>

      {filters.map((filter) => (
        <Select
          key={filter.name}
          items={filter.items}
          value={filter.value ?? ALL_VALUE}
          onValueChange={(value) => {
            if (debounceRef.current) {
              clearTimeout(debounceRef.current);
            }
            const trimmed = queryInput.trim();
            setLastDispatchedQuery(trimmed);
            updateParams({ q: trimmed, [filter.name]: value ?? ALL_VALUE });
          }}
        >
          <SelectTrigger className="w-full sm:w-52" aria-label={filter.label}>
            <SelectValue placeholder={filter.label}>
              {filter.items.find((item) => item.value === (filter.value ?? ALL_VALUE))?.label ??
                filter.label}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            {filter.items.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ))}
    </div>
  );
}
