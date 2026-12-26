
import { prisma } from "@/lib/prisma";
import { forbidden, unauthorized } from "next/navigation";
import { requireOwnerAccess } from "@/lib/owner-authorization";
import DashboardShell from "@/components/dashboard-shell";
import RepaymentsManager from "@/components/repayments-manager";

export const dynamic = "force-dynamic";

export default async function RepaymentsPage() {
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
        <h1>Repayments temporarily unavailable</h1>
      </main>
    );
  }

  return (
    <DashboardShell
      ownerName={owner.name || owner.email}
      activePage="repayments"
    >
      <RepaymentsManager />
    </DashboardShell>
  );
}
