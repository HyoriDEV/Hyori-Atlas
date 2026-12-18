"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  LockSimple,
  SignOut,
  Flag,
  CalendarBlank,
  IdentificationCard,
  Ticket,
  PenNib,
  ChatCircle,
  ClockCountdown,
  UsersThree,
  ShieldWarning,
  Info,
  SquaresFour,
  User,
  Shield,
  Gear,
  Newspaper,
  BookBookmark,
  Scroll,
  Scales,
  ChartBar,
  Gavel,
  Kanban,
  MagnifyingGlass,
  TerminalWindow,
  TShirt,
  Storefront,
  Robot,
  Image as PhosphorImage,
} from "@phosphor-icons/react";

import { GlobalSearchDialog } from "@/components/staff/global-search-dialog";
import { SidebarGroupFlyout } from "@/components/app-shell/sidebar-group-flyout";

import { cn } from "@/lib/utils";
import { signOutAction } from "@/lib/actions/auth-actions";
import { getSidebarBadgeCountsAction } from "@/lib/actions/sidebar-actions";
import type { NavIconKey } from "@/lib/navigation";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";

const iconMap: Record<NavIconKey, typeof Flag> = {
  flag: Flag,
  calendar: CalendarBlank,
  "id-card": IdentificationCard,
  ticket: Ticket,
  pen: PenNib,
  chat: ChatCircle,
  clock: ClockCountdown,
  users: UsersThree,
  shield: ShieldWarning,
  "shield-check": Shield,
  info: Info,
  "squares-four": SquaresFour,
  gear: Gear,
  newspaper: Newspaper,
  "book-bookmark": BookBookmark,
  scroll: Scroll,
  scales: Scales,
  chart: ChartBar,
  gavel: Gavel,
  kanban: Kanban,
  image: PhosphorImage,
  terminal: TerminalWindow,
  "t-shirt": TShirt,
  storefront: Storefront,
  robot: Robot,
};

export interface AppShellNavEntry {
  label: string;
  href: string;
  iconKey: NavIconKey;
  locked?: boolean;
  fullWidth?: boolean;
  hasNotification?: boolean;
  badgeCount?: number;
  maxBadgeCount?: number;
}

export interface AppShellNavGroup {
  title?: string;
  iconKey?: NavIconKey;
  items: AppShellNavEntry[];
}

export interface AppShellUser {
  id?: string;
  name: string;
  secondaryLabel: string;
  avatarUrl?: string | null;
  isStaff?: boolean;
}

export function AppShell({
  sectionLabel,
  navItems,
  navGroups,
  user,
  useFlyouts = false,
  children,
}: {
  sectionLabel: string;
  navItems?: AppShellNavEntry[];
  navGroups?: (AppShellNavGroup | AppShellNavEntry[])[];
  user: AppShellUser;
  useFlyouts?: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const initial = user.name.charAt(0).toUpperCase();
  const nav = navGroups ?? navItems;
  const [polledBadges, setPolledBadges] = useState<{
    nav: typeof nav;
    counts: Record<string, number>;
  }>();
  const countsOverride = polledBadges && polledBadges.nav === nav ? polledBadges.counts : {};
  const [isSearchOpen, setIsSearchOpen] = useState(false);

  useEffect(() => {
    if (!user.isStaff) return;

    function handleKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setIsSearchOpen((prev) => !prev);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [user.isStaff]);

  useEffect(() => {
    let isMounted = true;

    async function poll() {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") {
        return;
      }
      try {
        const counts = await getSidebarBadgeCountsAction();
        if (isMounted && counts) {
          setPolledBadges({ nav, counts });
        }
      } catch {
        // Ignorer les erreurs réseau passagères lors du polling
      }
    }

    const interval = setInterval(poll, 15000);

    function handleVisibilityOrFocus() {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        poll();
      }
    }

    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);

    return () => {
      isMounted = false;
      clearInterval(interval);
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
    };
  }, [nav]);

  const groups: AppShellNavGroup[] = (navGroups ?? (navItems ? [{ items: navItems }] : []))
    .map((group) => {
      if (Array.isArray(group)) {
        return { items: group };
      }
      return group;
    })
    .filter((group) => group.items.length > 0);

  const allNavItems = groups.flatMap((group) => group.items);
  const isServiceDetailPage =
    pathname?.startsWith("/staff/services/") || pathname?.startsWith("/player/services/");
  const isFullWidth =
    !pathname?.startsWith("/staff/rp-tracking/groups/") &&
    (isServiceDetailPage ||
      pathname === "/staff" ||
      allNavItems.some((item) => {
        if (!item.fullWidth) return false;
        const isExactRoot =
          item.href === "/player" ||
          item.href === "/staff" ||
          item.href === "/staff/tickets" ||
          item.href === "/staff/services" ||
          item.href === "/staff/backlog";
        return isExactRoot
          ? pathname === item.href
          : pathname === item.href || pathname?.startsWith(`${item.href}/`);
      }));

  const isConversationPage = Boolean(
    (pathname?.startsWith("/staff/tickets/") && pathname !== "/staff/tickets") ||
    (pathname?.startsWith("/player/tickets/") && pathname !== "/player/tickets") ||
    isServiceDetailPage ||
    (pathname?.startsWith("/staff/rp-tracking/") && pathname !== "/staff/rp-tracking") ||
    pathname === "/player/rp-tracking" ||
    pathname === "/staff/backlog" ||
    pathname === "/player/writing" ||
    pathname?.startsWith("/player/writing/")
  );

  const isStaffDashboard = sectionLabel === "Espace Staff";

  const renderNavItem = (item: AppShellNavEntry) => {
    const isExactRoot = item.href === "/staff" || item.href === "/player";
    const isActive = isExactRoot
      ? pathname === item.href
      : pathname === item.href || pathname?.startsWith(`${item.href}/`);
    const Icon = iconMap[item.iconKey];

    if (item.locked) {
      return (
        <SidebarMenuItem key={item.href}>
          <SidebarMenuButton
            aria-disabled
            tooltip="Verrouillé pour le moment"
            className="pointer-events-none h-9 gap-3 rounded-md px-2.5 opacity-50 transition-all duration-150 ease-out"
          >
            <Icon className="text-muted-foreground/60 size-4 shrink-0" />
            <span>{item.label}</span>
            <LockSimple className="text-muted-foreground/60 ml-auto size-3.5" />
          </SidebarMenuButton>
        </SidebarMenuItem>
      );
    }

    const currentBadgeCount =
      typeof countsOverride[item.href] === "number" ? countsOverride[item.href] : item.badgeCount;

    return (
      <SidebarMenuItem key={item.href}>
        <SidebarMenuButton
          isActive={isActive}
          render={<Link href={item.href} />}
          className={cn(
            "h-9 gap-3 rounded-md px-2.5 transition-all duration-150 ease-out",
            isActive && "font-medium"
          )}
        >
          <Icon
            className={cn(
              "size-4 shrink-0 transition-colors",
              isActive ? "text-primary" : "text-sidebar-foreground/70"
            )}
          />
          <span>{item.label}</span>
        </SidebarMenuButton>
        {(() => {
          if (typeof currentBadgeCount === "number" && currentBadgeCount > 0) {
            const max = item.maxBadgeCount ?? (item.href === "/staff/atlas" ? 999 : 99);
            return (
              <SidebarMenuBadge className="right-2">
                <span className="bg-primary/15 text-primary flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] leading-none font-semibold tabular-nums">
                  {currentBadgeCount > max ? `${max}+` : currentBadgeCount}
                </span>
              </SidebarMenuBadge>
            );
          }

          if (item.hasNotification && typeof countsOverride[item.href] !== "number") {
            return (
              <SidebarMenuBadge>
                <span className="bg-primary size-2 rounded-full" />
              </SidebarMenuBadge>
            );
          }

          return null;
        })()}
      </SidebarMenuItem>
    );
  };

  return (
    <SidebarProvider>
      <Sidebar>
        <SidebarHeader className="flex flex-col gap-3.5 px-4 pt-5 pb-2">
          <Link
            href="/"
            className="flex items-center gap-3.5 px-1 py-0.5 transition-opacity hover:opacity-85"
          >
            <Image
              src="/HYORI-LOGO-COMPRESSED.jpg"
              alt="Logo Hyori RP"
              width={48}
              height={48}
              className="size-12 shrink-0 rounded-[8px] object-cover shadow-xs"
            />
            <div className="flex min-w-0 flex-col">
              <span className="font-heading text-lg leading-tight font-medium">Hyori RP</span>
              <span className="text-sidebar-foreground/60 mt-0.5 text-xs tracking-wide uppercase">
                {sectionLabel}
              </span>
            </div>
          </Link>
          {user.isStaff && (
            <div className="px-1 pt-1">
              {isStaffDashboard ? (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8.5 w-full justify-start gap-2 text-xs font-medium transition-all duration-150 ease-out"
                  render={<Link href="/player" />}
                >
                  <User className="text-primary size-3.5 shrink-0" />
                  <span>Basculer sur Joueur</span>
                </Button>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8.5 w-full justify-start gap-2 text-xs font-medium transition-all duration-150 ease-out"
                  render={<Link href="/staff" />}
                >
                  <Shield className="text-primary size-3.5 shrink-0" />
                  <span>Basculer sur Staff</span>
                </Button>
              )}
            </div>
          )}
        </SidebarHeader>
        <SidebarContent className={cn("px-3.5 py-2.5", useFlyouts ? "gap-2" : "gap-4")}>
          {useFlyouts ? (
            <SidebarMenu className="gap-1">
              {groups.map((group, groupIndex) => {
                // Si le groupe n'a pas de titre (ex: Accueil [Dashboard + Atlas], ou Backlog seul) :
                // ses items restent affichés directement au premier niveau.
                if (!group.title) {
                  return (
                    <div key={groupIndex} className="flex flex-col gap-1">
                      {group.items.map(renderNavItem)}
                      {groupIndex === 0 && groups.length > 1 && (
                        <Separator className="my-1.5 opacity-50" />
                      )}
                    </div>
                  );
                }

                // Pour les groupes avec titre (Modération, Gestion RP, etc.) :
                // seul le groupe est affiché, et au survol s'ouvre la pop-up à droite.
                return (
                  <SidebarGroupFlyout
                    key={group.title ?? groupIndex}
                    group={group}
                    pathname={pathname}
                    countsOverride={countsOverride}
                    iconMap={iconMap}
                  />
                );
              })}
            </SidebarMenu>
          ) : (
            groups.map((group, groupIndex) => (
              <SidebarGroup key={group.title ?? groupIndex} className="p-0">
                {group.title && (
                  <SidebarGroupLabel className="text-sidebar-foreground/50 mb-1 flex h-7 items-center gap-2 px-2 text-[11px] font-semibold tracking-wider uppercase select-none">
                    <span className="shrink-0">{group.title}</span>
                    <span className="bg-sidebar-border/70 h-px flex-1" />
                  </SidebarGroupLabel>
                )}
                <SidebarGroupContent>
                  <SidebarMenu className="gap-1">{group.items.map(renderNavItem)}</SidebarMenu>
                </SidebarGroupContent>
                {groupIndex === 0 && !group.title && groups.length > 1 && (
                  <Separator className="mt-2.5 mb-1 opacity-50" />
                )}
              </SidebarGroup>
            ))
          )}
        </SidebarContent>
        <SidebarFooter className="flex flex-col gap-3 px-4 py-4">
          <Separator className="opacity-60" />
          <div className="flex items-center gap-3 px-1">
            <Avatar className="size-8">
              <AvatarImage src={user.avatarUrl ?? undefined} alt={user.name} />
              <AvatarFallback>{initial}</AvatarFallback>
            </Avatar>
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-sm font-medium">{user.name}</span>
              <span className="text-sidebar-foreground/60 truncate text-xs">
                {user.secondaryLabel}
              </span>
            </div>
            <AlertDialog>
              <AlertDialogTrigger
                render={
                  <button
                    type="button"
                    aria-label="Déconnexion"
                    className="text-sidebar-foreground/60 hover:text-sidebar-foreground cursor-pointer rounded-md p-1.5 transition-colors"
                  >
                    <SignOut className="size-4" />
                  </button>
                }
              />
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Se déconnecter</AlertDialogTitle>
                  <AlertDialogDescription>
                    Es-tu sûr de vouloir te déconnecter de ton compte ?
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Annuler</AlertDialogCancel>
                  <form action={signOutAction}>
                    <AlertDialogAction type="submit" variant="destructive">
                      Se déconnecter
                    </AlertDialogAction>
                  </form>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </SidebarFooter>
      </Sidebar>
      <SidebarInset className="flex h-svh max-h-svh flex-col overflow-hidden">
        <header className="border-border flex h-12 shrink-0 items-center justify-between gap-2 border-b px-4">
          <div className="flex min-w-0 items-center gap-2">
            <SidebarTrigger />
            <span className={cn("text-muted-foreground truncate text-sm")}>{sectionLabel}</span>
          </div>
          {user.isStaff && (
            <button
              type="button"
              onClick={() => setIsSearchOpen(true)}
              className="text-muted-foreground hover:text-foreground hover:bg-muted/60 border-border/50 bg-muted/20 flex shrink-0 cursor-pointer items-center gap-2 rounded-md border px-2.5 py-1 text-xs transition-colors select-none"
              title="Recherche globale (Ctrl+K)"
            >
              <MagnifyingGlass className="size-3.5 shrink-0 opacity-70" />
              <span className="hidden font-normal sm:inline">Recherche</span>
              <kbd className="border-border/70 bg-background/80 text-muted-foreground hidden items-center rounded border px-1.5 py-0.5 font-mono text-[10px] font-medium shadow-2xs sm:inline-flex">
                Ctrl K
              </kbd>
            </button>
          )}
        </header>
        <div
          className={cn(
            "min-h-0 flex-1 p-4 sm:p-6",
            isConversationPage ? "flex flex-col overflow-hidden" : "overflow-y-auto"
          )}
        >
          <div
            className={cn(
              "mx-auto flex w-full flex-1 flex-col",
              isConversationPage ? "h-full min-h-0" : "min-h-full",
              !isFullWidth && (isConversationPage ? "max-w-6xl" : "max-w-[960px]")
            )}
          >
            {children}
          </div>
        </div>
      </SidebarInset>
      {user.isStaff && <GlobalSearchDialog open={isSearchOpen} onOpenChange={setIsSearchOpen} />}
    </SidebarProvider>
  );
}
