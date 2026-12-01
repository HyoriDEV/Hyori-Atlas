import { getCurrentUser } from "@/lib/dal";
import { staffAtlasItem } from "@/lib/navigation";
import { prisma } from "@/lib/prisma";
import { getStaffPlayerPreview, staffPlayerPreviewSheets } from "@/lib/staff-player-preview";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ playerId: string }> }
) {
  const viewer = await getCurrentUser();
  if (!viewer || !staffAtlasItem.roles.includes(viewer.role)) {
    return new Response(null, { status: viewer ? 403 : 401 });
  }

  const { playerId } = await params;
  const player = await prisma.user.findUnique({
    where: { id: playerId },
    select: { registrationStatus: true, characterSheets: staffPlayerPreviewSheets },
  });

  if (!player) return new Response(null, { status: 404 });

  return Response.json(getStaffPlayerPreview(player), {
    headers: { "Cache-Control": "private, no-store" },
  });
}
