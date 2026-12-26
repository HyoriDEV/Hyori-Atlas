import {
  BdaReportStatus,
  CharacterSheetStatus,
  CharacterStatus,
  InterviewBookingStatus,
  RegistrationStatus,
  Role,
  SanctionSource,
  SanctionType,
  TicketCategory,
  TicketStatus,
} from "@/lib/generated/prisma/enums";

export type NavIconKey =
  | "flag"
  | "calendar"
  | "id-card"
  | "ticket"
  | "pen"
  | "chat"
  | "clock"
  | "users"
  | "shield"
  | "shield-check"
  | "info"
  | "squares-four"
  | "gear"
  | "newspaper"
  | "book-bookmark"
  | "scroll"
  | "scales"
  | "chart"
  | "gavel"
  | "kanban"
  | "image"
  | "terminal"
  | "t-shirt"
  | "storefront"
  | "robot";

export const registrationStatusRank: Record<RegistrationStatus, number> = {
  [RegistrationStatus.REJECTED]: -1,
  [RegistrationStatus.NEW]: 0,
  [RegistrationStatus.WAITLIST]: 1,
  [RegistrationStatus.WHITELIST_IN_PROGRESS]: 2,
  [RegistrationStatus.WHITELISTED]: 3,
};

export function isRegistrationStatusAtLeast(
  current: RegistrationStatus,
  required: RegistrationStatus
) {
  return registrationStatusRank[current] >= registrationStatusRank[required];
}

export interface NavGroup<T> {
  title?: string;
  iconKey?: NavIconKey;
  items: T[];
}

export interface PlayerNavItem {
  label: string;
  href: string;
  iconKey: NavIconKey;
  requiredStatus: RegistrationStatus;
  hiddenFromStatus?: RegistrationStatus;
  fullWidth?: boolean;
}

export type PlayerNavGroup = NavGroup<PlayerNavItem>;

export const playerRejectedNavItem: PlayerNavItem = {
  label: "Statut d'inscription",
  href: "/player/rejection",
  iconKey: "info",
  requiredStatus: RegistrationStatus.REJECTED,
};

const personalWritingNavItem: PlayerNavItem = {
  label: "Écriture de trame",
  href: "/player/writing",
  iconKey: "pen",
  requiredStatus: RegistrationStatus.NEW,
  fullWidth: true,
};

export const playerPendingNavGroups: PlayerNavGroup[] = [
  {
    title: "Inscription",
    items: [
      {
        label: "Premiers pas",
        href: "/player/getting-started",
        iconKey: "flag",
        requiredStatus: RegistrationStatus.NEW,
      },
      {
        label: "Fiche personnage",
        href: "/player/character-sheet",
        iconKey: "id-card",
        requiredStatus: RegistrationStatus.WHITELIST_IN_PROGRESS,
        fullWidth: true,
      },
      {
        label: "Entretien whitelist",
        href: "/player/interview",
        iconKey: "calendar",
        requiredStatus: RegistrationStatus.WHITELIST_IN_PROGRESS,
      },
      {
        label: "Tickets",
        href: "/player/tickets",
        iconKey: "ticket",
        requiredStatus: RegistrationStatus.NEW,
      },
    ],
  },
  {
    title: "Roleplay",
    items: [personalWritingNavItem],
  },
];

export const playerWhitelistedNavGroups: PlayerNavGroup[] = [
  {
    items: [
      {
        label: "Tableau de bord",
        href: "/player",
        iconKey: "squares-four",
        requiredStatus: RegistrationStatus.NEW,
        fullWidth: true,
      },
    ],
  },
  {
    title: "Roleplay",
    items: [
      {
        label: "Fiche personnage",
        href: "/player/character-sheet",
        iconKey: "id-card",
        requiredStatus: RegistrationStatus.WHITELIST_IN_PROGRESS,
        fullWidth: true,
      },
      personalWritingNavItem,
      {
        label: "Garde-robe",
        href: "/player/wardrobe",
        iconKey: "image",
        requiredStatus: RegistrationStatus.WHITELISTED,
      },
      {
        label: "Mes captures",
        href: "/player/gallery",
        iconKey: "image",
        requiredStatus: RegistrationStatus.WHITELISTED,
      },
    ],
  },
  {
    title: "Support",
    items: [
      {
        label: "Suivi RP",
        href: "/player/rp-tracking",
        iconKey: "chat",
        requiredStatus: RegistrationStatus.WHITELISTED,
      },
      {
        label: "Services",
        href: "/player/services",
        iconKey: "storefront",
        requiredStatus: RegistrationStatus.WHITELISTED,
      },
      {
        label: "Tickets",
        href: "/player/tickets",
        iconKey: "ticket",
        requiredStatus: RegistrationStatus.NEW,
      },
    ],
  },
];

export const playerNavGroups: PlayerNavGroup[] = playerPendingNavGroups;

export const playerNavItems: PlayerNavItem[] = [
  ...playerPendingNavGroups.flatMap((group) => group.items),
  ...playerWhitelistedNavGroups.flatMap((group) => group.items),
].filter((item, index, self) => index === self.findIndex((t) => t.href === item.href));

export const allStaffRoles: Role[] = [
  Role.ADMIN,
  Role.HELPER,
  Role.CONFLICT_MANAGEMENT,
  Role.RP_TRACKING,
  Role.EVENT,
  Role.DEVELOPER,
];

export interface StaffNavItem {
  label: string;
  href: string;
  iconKey: NavIconKey;
  roles: Role[];
  fullWidth?: boolean;
}

export type StaffNavGroup = NavGroup<StaffNavItem>;

export const staffDashboardItem: StaffNavItem = {
  label: "Tableau de bord",
  href: "/staff",
  iconKey: "squares-four",
  roles: allStaffRoles,
  fullWidth: true,
};

export const staffStatisticsItem: StaffNavItem = {
  label: "Statistiques",
  href: "/staff/statistics",
  iconKey: "chart",
  roles: allStaffRoles,
  fullWidth: true,
};

export const staffSettingsItem: StaffNavItem = {
  label: "Paramètres",
  href: "/staff/settings",
  iconKey: "gear",
  roles: [Role.ADMIN],
};

export const staffTicketsItem: StaffNavItem = {
  label: "Tickets",
  href: "/staff/tickets",
  iconKey: "ticket",
  roles: allStaffRoles,
  fullWidth: true,
};

export const serviceStaffRoles: Role[] = allStaffRoles;

export const staffServicesItem: StaffNavItem = {
  label: "Services",
  href: "/staff/services",
  iconKey: "storefront",
  roles: serviceStaffRoles,
  fullWidth: true,
};

export const backlogRoles: Role[] = [Role.ADMIN];
export const backlogManagerRoles: Role[] = [Role.ADMIN];

export const staffBacklogItem: StaffNavItem = {
  label: "Backlog",
  href: "/staff/backlog",
  iconKey: "kanban",
  roles: backlogRoles,
  fullWidth: true,
};

export const staffBdaReportsItem: StaffNavItem = {
  label: "Rapports GC",
  href: "/staff/bda-reports",
  iconKey: "shield",
  roles: [Role.ADMIN],
};

export const staffSanctionsItem: StaffNavItem = {
  label: "Sanctions",
  href: "/staff/sanctions",
  iconKey: "gavel",
  roles: allStaffRoles,
  fullWidth: true,
};

export const staffAtlasItem: StaffNavItem = {
  label: "Atlas des joueurs",
  href: "/staff/atlas",
  iconKey: "users",
  roles: allStaffRoles,
  fullWidth: true,
};

export const staffSkinsItem: StaffNavItem = {
  label: "Skins",
  href: "/staff/skins",
  iconKey: "t-shirt",
  roles: allStaffRoles,
};

export const staffRpGroupsItem: StaffNavItem = {
  label: "Groupes RP",
  href: "/staff/groups",
  iconKey: "users",
  roles: allStaffRoles,
  fullWidth: true,
};

export const staffDistributionItem: StaffNavItem = {
  label: "Distribution",
  href: "/staff/distribution",
  iconKey: "scales",
  roles: allStaffRoles,
  fullWidth: true,
};

export const staffRpTrackingItem: StaffNavItem = {
  label: "Suivi RP",
  href: "/staff/rp-tracking",
  iconKey: "chat",
  roles: allStaffRoles,
  fullWidth: true,
};

export const waitlistRoles: Role[] = [Role.ADMIN];
export const whitelistRoles: Role[] = [Role.ADMIN, Role.RP_TRACKING];

export const staffWaitlistItem: StaffNavItem = {
  label: "Liste d'attente",
  href: "/staff/waitlist",
  iconKey: "clock",
  roles: waitlistRoles,
};

export const staffInactiveWhitelistedItem: StaffNavItem = {
  label: "Whitelistés inactifs",
  href: "/staff/inactive-whitelisted",
  iconKey: "users",
  roles: staffAtlasItem.roles,
  fullWidth: true,
};

export const staffInterviewSlotsItem: StaffNavItem = {
  label: "Créneaux d'entretien",
  href: "/staff/interview-slots",
  iconKey: "calendar",
  roles: allStaffRoles,
  fullWidth: true,
};

export const staffInterviewGuideItem: StaffNavItem = {
  label: "Guide d'entretien",
  href: "/staff/interview-guide",
  iconKey: "scroll",
  roles: allStaffRoles,
};

export const staffNewsItem: StaffNavItem = {
  label: "Actualités",
  href: "/staff/news",
  iconKey: "newspaper",
  roles: [Role.ADMIN],
};

export const staffRulesItem: StaffNavItem = {
  label: "Règlement",
  href: "/staff/rules",
  iconKey: "book-bookmark",
  roles: [Role.ADMIN],
  fullWidth: true,
};

export const galleryRoles: Role[] = [Role.ADMIN];

export const staffGalleryItem: StaffNavItem = {
  label: "Galerie",
  href: "/staff/gallery",
  iconKey: "image",
  roles: galleryRoles,
  fullWidth: true,
};

export const staffLogsItem: StaffNavItem = {
  label: "Logs serveur",
  href: "/staff/logs",
  iconKey: "terminal",
  roles: [Role.ADMIN, Role.DEVELOPER, Role.RP_TRACKING],
  fullWidth: true,
};

export const staffMcpItem: StaffNavItem = {
  label: "Connecteur IA",
  href: "/staff/mcp",
  iconKey: "robot",
  roles: allStaffRoles,
  fullWidth: true,
};

export const staffStaffTeamItem: StaffNavItem = {
  label: "Équipe staff",
  href: "/staff/staff-team",
  iconKey: "shield-check",
  roles: [Role.ADMIN],
  fullWidth: true,
};

export const staffNavItems: StaffNavItem[] = [
  staffDashboardItem,
  staffTicketsItem,
  staffServicesItem,
  staffRpTrackingItem,
  staffAtlasItem,
  staffBacklogItem,
  staffBdaReportsItem,
  staffSanctionsItem,
  staffSkinsItem,
  staffRpGroupsItem,
  staffDistributionItem,
  staffWaitlistItem,
  staffInactiveWhitelistedItem,
  staffInterviewSlotsItem,
  staffInterviewGuideItem,
  staffGalleryItem,
  staffNewsItem,
  staffRulesItem,
  staffStaffTeamItem,
  staffStatisticsItem,
  staffLogsItem,
  staffMcpItem,
  staffSettingsItem,
];

export function getStaffNavGroups(role: Role): StaffNavGroup[] {
  const overviewGroup: StaffNavGroup = {
    items: [
      staffTicketsItem,
      staffServicesItem,
      staffRpTrackingItem,
      staffAtlasItem,
      staffMcpItem,
    ],
  };

  const backlogStandaloneGroup: StaffNavGroup = {
    items: [staffBacklogItem],
  };

  if (role === Role.ADMIN) {
    return [
      overviewGroup,
      backlogStandaloneGroup,
      {
        title: "Modération",
        iconKey: "shield",
        items: [staffBdaReportsItem, staffSanctionsItem, staffSkinsItem],
      },
      {
        title: "Gestion RP",
        iconKey: "users",
        items: [staffRpGroupsItem, staffDistributionItem],
      },
      {
        title: "Admission",
        iconKey: "clock",
        items: [
          staffWaitlistItem,
          staffInactiveWhitelistedItem,
          staffInterviewSlotsItem,
          staffInterviewGuideItem,
        ],
      },
      {
        title: "Contenu",
        iconKey: "newspaper",
        items: [staffGalleryItem, staffNewsItem, staffRulesItem],
      },
      {
        title: "Administration",
        iconKey: staffStaffTeamItem.iconKey,
        items: [staffStaffTeamItem, staffStatisticsItem, staffLogsItem],
      },
      { items: [staffSettingsItem] },
    ];
  }

  return [
    overviewGroup,
    {
      title: "Modération",
      iconKey: "shield",
      items: [staffSanctionsItem, staffSkinsItem],
    },
    {
      title: "Gestion RP",
      iconKey: "users",
      items: [staffRpGroupsItem, staffDistributionItem],
    },
    {
      title: "Admission",
      iconKey: "clock",
      items: [
        ...(staffWaitlistItem.roles.includes(role) ? [staffWaitlistItem] : []),
        staffInactiveWhitelistedItem,
        staffInterviewSlotsItem,
        staffInterviewGuideItem,
      ],
    },
    {
      title: "Administration",
      iconKey: staffStaffTeamItem.iconKey,
      items: [staffStatisticsItem, ...(staffLogsItem.roles.includes(role) ? [staffLogsItem] : [])],
    },
  ];
}

export const staffNavGroups: StaffNavGroup[] = getStaffNavGroups(Role.ADMIN);

export const characterSheetReviewerRoles: Role[] = [Role.ADMIN, Role.RP_TRACKING];
export const characterSheetViewerRoles: Role[] = staffAtlasItem.roles;
export const rpTrackingStaffRoles: Role[] = allStaffRoles;
export const rpTrackingDeleteRoles: Role[] = [Role.ADMIN];
export const rpManagementRoles: Role[] = allStaffRoles;
export const secretTicketStaffRoles: Role[] = [Role.ADMIN];
export const ticketStaffRoles: Role[] = allStaffRoles;

export const staffRoleLabels: Record<Role, string> = {
  [Role.ADMIN]: "Administrateur",
  [Role.HELPER]: "Helper",
  [Role.CONFLICT_MANAGEMENT]: "Gestion des conflits",
  [Role.RP_TRACKING]: "Équipe Suivi RP",
  [Role.EVENT]: "Équipe Événementiel",
  [Role.DEVELOPER]: "Développeur",
  [Role.PLAYER]: "Joueur",
};

export const roleLabels = staffRoleLabels;

export const registrationStatusLabels: Record<RegistrationStatus, string> = {
  [RegistrationStatus.NEW]: "Nouvel inscrit",
  [RegistrationStatus.WAITLIST]: "Liste d'attente",
  [RegistrationStatus.WHITELIST_IN_PROGRESS]: "En whitelist",
  [RegistrationStatus.WHITELISTED]: "Whitelisté·e",
  [RegistrationStatus.REJECTED]: "Non retenu·e",
};

export const ticketCategoryLabels: Record<TicketCategory, string> = {
  [TicketCategory.RP]: "Ticket RP",
  [TicketCategory.TECHNIQUE]: "Ticket technique",
};

export const ticketCategoryPluralLabels: Record<TicketCategory, string> = {
  [TicketCategory.RP]: "Tickets RP",
  [TicketCategory.TECHNIQUE]: "Tickets techniques",
};

export function formatTicketCategoryName(name?: string | null): string {
  if (!name) return "";
  const trimmed = name.trim();
  if (trimmed.toLowerCase() === "roleplay") return "Ticket RP";
  if (trimmed.toLowerCase() === "technique") return "Ticket technique";
  return trimmed;
}

export function formatTicketCategoryPluralName(name?: string | null): string {
  if (!name) return "";
  const trimmed = name.trim();
  if (trimmed.toLowerCase() === "roleplay" || trimmed.toLowerCase() === "ticket rp")
    return "Tickets RP";
  if (trimmed.toLowerCase() === "technique" || trimmed.toLowerCase() === "ticket technique")
    return "Tickets techniques";
  return trimmed;
}

export function isTechniqueCategory(
  categoryConfig?: { slug?: string | null; name?: string | null } | null,
  categoryEnum?: TicketCategory | null
): boolean {
  if (categoryEnum === TicketCategory.TECHNIQUE) return true;
  if (!categoryConfig) return false;
  const slug = (categoryConfig.slug ?? "").toLowerCase();
  const name = (categoryConfig.name ?? "").toLowerCase();
  return (
    slug === "technique" ||
    slug === "dev" ||
    slug === "tech" ||
    slug.includes("tech") ||
    slug.includes("dev") ||
    name.includes("technique") ||
    name.includes("tech") ||
    name.includes("dev") ||
    name.includes("développement") ||
    name.includes("developpement")
  );
}

export const ticketStatusLabels: Record<TicketStatus, string> = {
  [TicketStatus.PENDING_STAFF]: "En attente du staff",
  [TicketStatus.PENDING_PLAYER]: "En attente du joueur",
  [TicketStatus.ARCHIVED]: "Archivé",
};

export const characterSheetStatusLabels: Record<CharacterSheetStatus, string> = {
  [CharacterSheetStatus.DRAFT]: "Brouillon",
  [CharacterSheetStatus.PENDING_STAFF]: "À évaluer (staff)",
  [CharacterSheetStatus.PENDING_PLAYER]: "En rédaction (joueur)",
  [CharacterSheetStatus.VALIDATED]: "Validée",
};

export const characterStatusLabels: Record<CharacterStatus, string> = {
  [CharacterStatus.ACTIVE]: "Actif",
  [CharacterStatus.DEAD]: "Mort",
  [CharacterStatus.DISABLED]: "Désactivé",
};

export const interviewBookingStatusLabels: Record<InterviewBookingStatus, string> = {
  [InterviewBookingStatus.REGISTERED]: "Inscrit",
  [InterviewBookingStatus.CHANGES_REQUESTED]: "Modifications demandées",
  [InterviewBookingStatus.ACCEPTED]: "Accepté",
};

export const bdaReportStatusLabels: Record<BdaReportStatus, string> = {
  [BdaReportStatus.UNREAD]: "Non lu",
  [BdaReportStatus.RESOLVED]: "Résolu",
  [BdaReportStatus.ARCHIVED]: "Archivé",
};

export const sanctionTypeLabels: Record<SanctionType, string> = {
  [SanctionType.WARNING]: "Avertissement",
  [SanctionType.SUSPENSION]: "Suspension",
  [SanctionType.EXCLUSION]: "Exclusion",
};

export const sanctionSourceLabels: Record<SanctionSource, string> = {
  [SanctionSource.WEB]: "Atlas",
  [SanctionSource.GAME]: "En jeu",
};
