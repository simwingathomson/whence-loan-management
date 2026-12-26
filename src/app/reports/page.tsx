
import { prisma } from "@/lib/prisma";
import { forbidden, unauthorized } from "next/navigation";
import { requireOwnerAccess } from "@/lib/owner-authorization";
import DashboardShell from "@/components/dashboard-shell";
import ReportsManager from "@/components/reports-manager";

export const dynamic = "force-dynamic";

export default async function ReportsPage() {
  // Only the configured owner can access reports.
  const access = await requireOwnerAccess();

  if (!access.authorized) {
    if (access.status === 401) unauthorized();
    forbidden();
  }

  const owner = await prisma.user.findUnique({
    where: { id: access.ownerId },
    select: { name: true, email: true },
  });

  if (!owner) {
    return (
      <main>
        <h1>Reports temporarily unavailable</h1>
      </main>
    );
  }

  return (
    <DashboardShell
      ownerName={owner.name || owner.email}
      activePage="reports"
    >
      <ReportsManager />
    </DashboardShell>
  );
}
