import { PlayerPreviewLink } from "@/components/staff/player-preview-link";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { SkinHead } from "@/components/ui/skin-head";
import type { Prisma } from "@/lib/generated/prisma/client";
import { getStaffPlayerPreview, staffPlayerPreviewSheets } from "@/lib/staff-player-preview";

export const servicePersonSelect = {
  minecraftUsername: true,
  discordDisplayName: true,
  discordAvatarUrl: true,
  registrationStatus: true,
  characterSheets: staffPlayerPreviewSheets,
} satisfies Prisma.UserSelect;

export function ServicePersonLink({
  href,
  person,
  compact = false,
}: {
  href: string;
  person: Prisma.UserGetPayload<{ select: typeof servicePersonSelect }>;
  compact?: boolean;
}) {
  const { minecraftUsername, discordDisplayName, discordAvatarUrl } = person;
  const name = minecraftUsername ?? discordDisplayName;
  const avatarClass = compact ? "data-[size=sm]:size-4" : undefined;

  return (
    <PlayerPreviewLink
      href={href}
      preview={getStaffPlayerPreview(person)}
      className={
        compact
          ? "flex max-w-full items-start gap-1.5"
          : "inline-flex items-center gap-2 font-medium"
      }
    >
      {minecraftUsername ? (
        <SkinHead
          aria-hidden="true"
          size="sm"
          username={minecraftUsername}
          className={avatarClass}
        />
      ) : (
        <Avatar aria-hidden="true" size="sm" className={avatarClass}>
          <AvatarImage src={discordAvatarUrl ?? undefined} alt="" />
          <AvatarFallback>{name.charAt(0).toUpperCase()}</AvatarFallback>
        </Avatar>
      )}
      <span className="min-w-0 wrap-anywhere">{name}</span>
    </PlayerPreviewLink>
  );
}
