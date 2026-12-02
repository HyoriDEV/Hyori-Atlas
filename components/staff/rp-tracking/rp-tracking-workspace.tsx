"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import Link from "next/link";
import {
  BookOpen,
  ArrowSquareOut,
  Columns,
  Clock,
  Tabs as TabsIcon,
  CheckCircle,
  ChatCircle,
} from "@phosphor-icons/react";

import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { FormattedDate } from "@/components/ui/formatted-date";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SkinHead } from "@/components/ui/skin-head";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { AtlasBackButton } from "@/components/dashboard/atlas-back-button";
import { ConversationChat } from "@/components/conversations/conversation-chat";
import { ChapterReader, type ChapterItem } from "@/components/dashboard/chapter-reader";
import {
  CharacterSwitcher,
  type CharacterItemSummary,
} from "@/components/player/character-switcher";
import { MarkHandledButton } from "@/components/staff/rp-tracking/mark-handled-button";
import { PlayerPreviewLink } from "@/components/staff/player-preview-link";
import { MarkdownExportLink } from "@/components/markdown-export-link";
import { sendStaffConversationMessage } from "@/lib/actions/rp-tracking-actions";
import type { SerializedConversationMessage } from "@/lib/services/conversation-events";
import type { StaffPlayerPreview } from "@/lib/staff-player-preview";

export interface RpTrackingWorkspaceProps {
  conversationId: string;
  initialMessages: SerializedConversationMessage[];
  viewerId: string;
  player: {
    id: string;
    playerName: string;
    minecraftUsername: string | null;
    discordDisplayName: string;
    discordUsername: string;
    discordAvatarUrl: string | null;
  };
  playerPreview: StaffPlayerPreview;
  handledState: {
    isPending: boolean;
    lastHandledByName: string | null;
  };
  characters: CharacterItemSummary[];
  selectedCharacter?: { id: string } | null;
  chapters: ChapterItem[];
}

/** Largeur du chat de suivi (en % de l'espace de travail, écrans larges). */
const CHAT_WIDTH_DEFAULT = 40;
const CHAT_WIDTH_MIN = 25;
const CHAT_WIDTH_MAX = 75;
const CHAT_WIDTH_STORAGE_KEY = "hyori-atlas:rp-tracking:chat-width";
const LAYOUT_STORAGE_KEY = "hyori-atlas:rp-tracking:layout";

/** Disposition sur grand écran : trame et chat côte à côte, ou dans deux onglets. */
type WorkspaceLayout = "split" | "tabs";

function clampChatWidth(value: number) {
  return Math.min(CHAT_WIDTH_MAX, Math.max(CHAT_WIDTH_MIN, Math.round(value)));
}

function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Stockage indisponible (navigation privée…) : le réglage vaut pour la page seulement.
  }
}

/**
 * Largeur du chat et disposition de l’espace, mémorisées par navigateur.
 */
function useChatLayout() {
  const [chatWidth, setChatWidth] = useState(CHAT_WIDTH_DEFAULT);
  const [layout, setLayout] = useState<WorkspaceLayout>("split");

  // Lu après le montage : le rendu serveur ne connaît pas le stockage du navigateur.
  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect */
    const savedWidth = Number(readStorage(CHAT_WIDTH_STORAGE_KEY));
    if (Number.isFinite(savedWidth) && savedWidth > 0) {
      setChatWidth(clampChatWidth(savedWidth));
    }
    setLayout(readStorage(LAYOUT_STORAGE_KEY) === "tabs" ? "tabs" : "split");
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  const updateChatWidth = useCallback((value: number) => {
    const next = clampChatWidth(value);
    setChatWidth(next);
    writeStorage(CHAT_WIDTH_STORAGE_KEY, String(next));
  }, []);

  const toggleLayout = useCallback(() => {
    setLayout((prev) => {
      const next: WorkspaceLayout = prev === "split" ? "tabs" : "split";
      writeStorage(LAYOUT_STORAGE_KEY, next);
      return next;
    });
  }, []);

  return {
    chatWidth,
    layout,
    updateChatWidth,
    toggleLayout,
  };
}

export function RpTrackingWorkspace({
  conversationId,
  initialMessages,
  viewerId,
  player,
  playerPreview,
  handledState,
  characters,
  selectedCharacter,
  chapters,
}: RpTrackingWorkspaceProps) {
  const { chatWidth, layout, updateChatWidth, toggleLayout } = useChatLayout();
  const isTabsLayout = layout === "tabs";
  const panelId = useId();
  const layoutLabel = isTabsLayout ? "Afficher côte à côte" : "Afficher en onglets";
  const workspaceRef = useRef<HTMLDivElement>(null);
  // Onglet affiché : toujours sous `lg`, et sur grand écran en disposition « onglets ».
  const [mobilePanel, setMobilePanel] = useState<"narration" | "suivi">("suivi");

  // Dernière modification de la trame par le joueur (chapitre le plus récemment modifié).
  const narrationUpdatedAt = chapters.reduce<number | null>((latest, chapter) => {
    const time = chapter.updatedAt ? new Date(chapter.updatedAt).getTime() : NaN;
    if (Number.isNaN(time)) return latest;
    return latest === null || time > latest ? time : latest;
  }, null);
  const [isResizing, setIsResizing] = useState(false);

  function widthFromPointer(clientX: number) {
    const rect = workspaceRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return chatWidth;
    return ((rect.right - clientX) / rect.width) * 100;
  }

  function handleSeparatorPointerDown(event: PointerEvent<HTMLDivElement>) {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsResizing(true);
  }

  function handleSeparatorPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!isResizing) return;
    updateChatWidth(widthFromPointer(event.clientX));
  }

  function handleSeparatorPointerUp(event: PointerEvent<HTMLDivElement>) {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    setIsResizing(false);
  }

  function handleSeparatorKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    // Le chat est à droite : flèche gauche = chat plus large.
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      updateChatWidth(chatWidth + 5);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      updateChatWidth(chatWidth - 5);
    }
  }

  const narrationFooter = (
    <footer className="border-border/60 bg-muted/15 text-muted-foreground hidden min-h-12 shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t px-5 py-2.5 text-xs lg:flex">
      <Badge
        variant={handledState.isPending ? "destructive" : "secondary"}
        className={cn(
          "gap-1 px-2 text-xs",
          !handledState.isPending &&
            "border-emerald-500/20 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
        )}
      >
        {handledState.isPending ? <Clock /> : <CheckCircle />}
        {handledState.isPending
          ? "À traiter"
          : handledState.lastHandledByName
            ? `Traité par ${handledState.lastHandledByName}`
            : "Traité"}
      </Badge>
      {narrationUpdatedAt !== null && (
        <span>
          Modifiée le <FormattedDate date={narrationUpdatedAt} style="compact" withTime />
        </span>
      )}
    </footer>
  );

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col gap-3">
      {/* Barre supérieure unifiée */}
      <div className="border-border/70 bg-card/60 flex shrink-0 items-center justify-between gap-2 rounded-xl border p-2.5 shadow-xs sm:gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <AtlasBackButton href="/staff/rp-tracking" />

          {/* Joueur & Avatar */}
          <PlayerPreviewLink
            href={`/staff/atlas/${player.id}`}
            preview={playerPreview}
            className="flex min-w-0 items-center gap-2.5"
          >
            {player.minecraftUsername ? (
              <SkinHead size="sm" username={player.minecraftUsername} />
            ) : (
              <Avatar size="sm">
                <AvatarImage src={player.discordAvatarUrl ?? undefined} alt={player.playerName} />
                <AvatarFallback>{player.playerName.charAt(0).toUpperCase()}</AvatarFallback>
              </Avatar>
            )}
            <div className="flex min-w-0 flex-col">
              <span className="font-heading text-foreground truncate text-base font-semibold">
                {player.playerName}
              </span>
              <span className="text-muted-foreground truncate text-xs">
                {player.discordDisplayName} ({player.discordUsername})
              </span>
            </div>
          </PlayerPreviewLink>
        </div>

        {/* Actions à droite */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {/* Bouton bascule traité */}
          <MarkHandledButton
            conversationId={conversationId}
            isHandled={!handledState.isPending}
            playerName={player.playerName}
            variant="header"
            compactOnMobile
          />

          {/* Disposition grand écran : côte à côte ou onglets */}
          <button
            type="button"
            onClick={toggleLayout}
            className={cn(
              buttonVariants({ variant: "outline", size: "icon" }),
              "hidden lg:inline-flex"
            )}
            title={layoutLabel}
            aria-label={layoutLabel}
          >
            {isTabsLayout ? <Columns className="size-3.5" /> : <TabsIcon className="size-3.5" />}
          </button>

          {/* Lien direct Atlas */}
          <Link
            href={`/staff/atlas/${player.id}`}
            className={cn(buttonVariants({ variant: "outline", size: "icon" }))}
            title="Ouvrir la fiche Atlas"
            aria-label="Ouvrir la fiche Atlas"
          >
            <ArrowSquareOut className="size-3.5" />
          </Link>
          <MarkdownExportLink
            kind="suivi-rp"
            id={player.id}
            characterId={selectedCharacter?.id}
            staff
          />
        </div>
      </div>

      {/* Sélecteur de personnage si plusieurs personnages */}
      {characters.length > 1 && selectedCharacter && (
        <div className="shrink-0">
          <CharacterSwitcher characters={characters} selectedCharacterId={selectedCharacter.id} />
        </div>
      )}

      {/* Onglets sur mobile et en disposition « onglets » */}
      <Tabs
        value={mobilePanel}
        onValueChange={(value) => setMobilePanel(value as "narration" | "suivi")}
        className={cn("shrink-0", !isTabsLayout && "lg:hidden")}
      >
        <TabsList className="w-full group-data-horizontal/tabs:h-11">
          <TabsTrigger value="narration" aria-controls={`${panelId}-narration`}>
            <BookOpen />
            Narration
          </TabsTrigger>
          <TabsTrigger value="suivi" aria-controls={`${panelId}-chat`}>
            <ChatCircle />
            Chat
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {/* Espace de travail principal : trame à gauche, chat de suivi à droite (largeur réglable) */}
      <div
        ref={workspaceRef}
        className={cn(
          "flex min-h-0 flex-1 flex-col gap-4 overflow-hidden lg:flex-row lg:gap-0",
          isResizing && "cursor-col-resize select-none"
        )}
        style={{ "--rp-chat-width": `${chatWidth}%` } as CSSProperties}
      >
        <div
          id={`${panelId}-narration`}
          role="region"
          aria-label="Narration RP"
          className={cn(
            "flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden",
            mobilePanel !== "narration" && (isTabsLayout ? "hidden" : "max-lg:hidden")
          )}
        >
          {chapters.length > 0 ? (
            <ChapterReader chapters={chapters} footer={narrationFooter} compactOnMobile />
          ) : (
            <Card className="min-h-0 flex-1 gap-0 p-0">
              <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 overflow-y-auto p-4 text-center">
                <div className="border-border bg-muted/40 flex size-12 items-center justify-center rounded-xl border">
                  <BookOpen className="text-muted-foreground size-6" />
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-sm font-semibold">Aucune narration rédigée</span>
                  <p className="text-muted-foreground max-w-sm text-xs">
                    Ce joueur n&apos;a pas encore rédigé de chapitre de trame pour son personnage.
                  </p>
                </div>
              </div>
              {narrationFooter}
            </Card>
          )}
        </div>

        {/* Séparateur glissable (écrans larges) ; double-clic = largeur par défaut */}
        {!isTabsLayout && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Redimensionner le chat de suivi"
            aria-valuemin={CHAT_WIDTH_MIN}
            aria-valuemax={CHAT_WIDTH_MAX}
            aria-valuenow={chatWidth}
            tabIndex={0}
            title="Glisser pour redimensionner · double-clic pour réinitialiser"
            onPointerDown={handleSeparatorPointerDown}
            onPointerMove={handleSeparatorPointerMove}
            onPointerUp={handleSeparatorPointerUp}
            onPointerCancel={handleSeparatorPointerUp}
            onDoubleClick={() => updateChatWidth(CHAT_WIDTH_DEFAULT)}
            onKeyDown={handleSeparatorKeyDown}
            className="group relative hidden w-4 shrink-0 cursor-col-resize touch-none outline-none lg:block"
          >
            <span
              className={cn(
                "bg-border/70 group-hover:bg-primary/50 group-focus-visible:bg-primary/70 absolute inset-y-0 left-1/2 w-px -translate-x-1/2 transition-colors",
                isResizing && "bg-primary/70"
              )}
            />
          </div>
        )}

        <div
          id={`${panelId}-chat`}
          role="region"
          aria-label="Chat du suivi RP"
          className={cn(
            "flex min-h-0 min-w-0 flex-col overflow-hidden max-lg:flex-1",
            mobilePanel !== "suivi" && (isTabsLayout ? "hidden" : "max-lg:hidden"),
            isTabsLayout ? "lg:flex-1" : "lg:w-[var(--rp-chat-width)] lg:shrink-0"
          )}
        >
          <ConversationChat
            conversationId={conversationId}
            initialMessages={initialMessages}
            viewerId={viewerId}
            viewerIsStaff
            showPlayerPreviews
            sendAction={sendStaffConversationMessage}
            emptyBadge="Début du suivi RP."
            composerMaxHeight="40vh"
            className="min-h-0 flex-1"
          />
        </div>
      </div>
    </div>
  );
}
