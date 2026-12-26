
import { prisma } from "@/lib/prisma";
import { forbidden, unauthorized } from "next/navigation";
import { requireOwnerAccess } from "@/lib/owner-authorization";
import DashboardShell from "@/components/dashboard-shell";
import SettingsManager from "@/components/settings-manager";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  // Restrict access to the configured WHENCE owner.
  const access = await requireOwnerAccess();

  if (!access.authorized) {
    if (access.status === 401) unauthorized();
    forbidden();
  }

  // Retrieve the signed-in owner's display details.
  const owner = await prisma.user.findUnique({
    where: { id: access.ownerId },
    select: { name: true, email: true },
  });

  if (!owner) {
    return <main><h1>Settings temporarily unavailable</h1></main>;
  }

  return (
    <DashboardShell
      ownerName={owner.name || owner.email}
      activePage="settings"
    >
      <SettingsManager />
    </DashboardShell>
  );
}
