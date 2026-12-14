"use client";
import { useState, useTransition, useEffect } from "react";
import { wardrobeAction } from "@/lib/actions/wardrobe-actions";
import { CharacterSkinPreview } from "@/components/player/character-skin-preview";
import { WardrobeHead } from "@/components/wardrobe-head";
import { Button } from "@/components/ui/button";
import { UploadSimple } from "@phosphor-icons/react";
import { Input } from "@/components/ui/input";

type Skin = { id: string; name: string; model: string; url: string; active: boolean };
type Props = {
  sheetId: string;
  character: string;
  username: string | null;
  officialUrl: string | null;
  officialModel: string | null;
  limit: number;
  skins: Skin[];
};

export function WardrobePanel({
  sheetId,
  character,
  username,
  officialUrl,
  officialModel,
  limit,
  skins,
}: Props) {
  const [pending, start] = useTransition();
  const [notice, setNotice] = useState<{ ok: boolean; message: string }>();
  const [selected, setSelected] = useState(skins.find((s) => s.active)?.id ?? skins[0]?.id ?? "");
  const [file, setFile] = useState<File>();
  const [preview, setPreview] = useState("");
  const [model, setModel] = useState("classic");
  const [generation, setGeneration] = useState(0);
  const current = skins.find((s) => s.id === selected);
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview]
  );
  function clearFile() {
    setFile(undefined);
    setPreview("");
    setGeneration((n) => n + 1);
  }
  function choose(next?: File) {
    if (!next) return;
    if (next.type !== "image/png" || next.size > 131072) {
      setNotice({ ok: false, message: "Choisis un PNG de 128 Ko maximum." });
      return;
    }
    setNotice(undefined);
    setFile(next);
    setPreview(URL.createObjectURL(next));
  }
  function submit(action: string, form = new FormData()) {
    form.set("action", action);
    form.set("sheetId", sheetId);
    form.set("id", current?.id ?? "");
    setNotice(undefined);
    start(async () => {
      try {
        const result = await wardrobeAction(form);
        setNotice(result);
        if (result.ok && action === "upload") {
          clearFile();
          setSelected(result.addedId ?? "");
        }
        if (result.ok && action === "delete") setSelected("");
      } catch {
        setNotice({ ok: false, message: "Atlas est indisponible. Réessaie plus tard." });
      }
    });
  }
  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-semibold">Garde-robe</h1>
          <p className="text-muted-foreground text-sm">
            {character} · {skins.length} / {limit} skins
          </p>
        </div>
      </header>
      {(pending || notice) && (
        <div
          role="status"
          className={notice?.ok === false ? "text-destructive text-sm" : "text-sm"}
        >
          {pending
            ? preview
              ? "Signature du skin en cours…"
              : "Enregistrement…"
            : notice?.message}
        </div>
      )}
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="space-y-5">
          {skins.length > 0 && (
            <section className="bg-card space-y-4 rounded-xl border p-5">
              <h2 className="font-heading font-semibold">Mes skins</h2>

              <div className="grid gap-2 sm:grid-cols-2">
                {skins.map((s) => (
                  <button
                    type="button"
                    disabled={pending}
                    key={s.id}
                    aria-pressed={s === current && !preview}
                    onClick={() => {
                      clearFile();
                      setSelected(s.id);
                      setNotice(undefined);
                    }}
                    className="hover:bg-muted aria-pressed:border-primary aria-pressed:bg-muted flex cursor-pointer items-center gap-3 rounded-lg border p-3 text-left"
                  >
                    <WardrobeHead url={s.url} />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{s.name}</span>
                      <span className="text-muted-foreground text-xs">
                        {s.model === "slim" ? "Bras fins" : "Classique"}
                        {s.active ? " · Équipé" : ""}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
              {current && !preview && (
                <div className="space-y-3 border-t pt-4">
                  <form
                    key={current.id + current.name}
                    className="flex gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      submit("rename", new FormData(e.currentTarget));
                    }}
                  >
                    <Input
                      name="name"
                      aria-label="Nom du skin"
                      maxLength={32}
                      required
                      defaultValue={current.name}
                    />
                    <Button type="submit" disabled={pending} variant="outline">
                      Renommer
                    </Button>
                  </form>
                  <div className="flex flex-wrap gap-2">
                    {!current.active && (
                      <Button
                        variant="destructive"
                        disabled={pending}
                        onClick={() => {
                          if (window.confirm("Supprimer définitivement « " + current.name + " » ?"))
                            submit("delete");
                        }}
                      >
                        Supprimer
                      </Button>
                    )}
                  </div>
                </div>
              )}
            </section>
          )}
          {skins.length < limit && (
            <form
              key={generation}
              className="bg-card space-y-4 rounded-xl border p-5"
              onSubmit={(e) => {
                e.preventDefault();
                if (!file) return;
                const data = new FormData(e.currentTarget);
                data.set("file", file);
                submit("upload", data);
              }}
            >
              <h2 className="font-heading font-semibold">Importer un skin</h2>
              <fieldset disabled={pending} className="space-y-3">
                <Input
                  name="name"
                  required
                  maxLength={32}
                  placeholder="Nom du skin"
                  aria-label="Nom du skin"
                />
                <label
                  className="hover:bg-muted/50 focus-within:ring-ring flex cursor-pointer flex-col items-center gap-1 rounded-xl border-2 border-dashed p-5 text-sm focus-within:ring-2"
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (!pending) choose(e.dataTransfer.files[0]);
                  }}
                >
                  <input
                    className="sr-only"
                    type="file"
                    accept="image/png"
                    aria-label="Importer un PNG"
                    onChange={(e) => {
                      choose(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                  <UploadSimple size={24} className="text-muted-foreground mb-1" />
                  <span className="max-w-full truncate font-medium">
                    {file?.name ?? "Glisse ton skin ici ou clique pour parcourir"}
                  </span>
                  <span className="text-muted-foreground text-xs">
                    PNG · 64 × 64 px · 128 Ko max.
                  </span>
                </label>
                <div className="flex gap-5 text-sm">
                  {["classic", "slim"].map((m) => (
                    <label key={m} className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="model"
                        value={m}
                        checked={model === m}
                        onChange={() => setModel(m)}
                      />
                      {m === "slim" ? "Bras fins (Slim)" : "Classique"}
                    </label>
                  ))}
                </div>
                <p className="text-muted-foreground text-xs">
                  MineSkin · Image non répertoriée, accessible par lien.
                </p>
                <div className="flex gap-2">
                  <Button disabled={!preview || pending} type="submit">
                    Ajouter à ma garde-robe
                  </Button>
                  {preview && (
                    <Button type="button" variant="ghost" onClick={clearFile}>
                      Annuler
                    </Button>
                  )}
                </div>
              </fieldset>
            </form>
          )}
        </div>
        <CharacterSkinPreview
          compact
          exactTexture={Boolean(preview || current)}
          key={preview + selected + model}
          username={username}
          skinUrl={preview || current?.url || officialUrl}
          model={preview ? model : (current?.model ?? officialModel)}
        />
      </div>
    </div>
  );
}
