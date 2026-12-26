
import { prisma } from "@/lib/prisma";
import { forbidden, unauthorized } from "next/navigation";
import { requireOwnerAccess } from "@/lib/owner-authorization";
import DashboardShell from "@/components/dashboard-shell";
import LoansManager from "@/components/loans-manager";

export const dynamic = "force-dynamic";

export default async function LoansPage() {
  // Verify that the signed-in user is the authorised owner.
  const access = await requireOwnerAccess();

  if (!access.authorized) {
    if (access.status === 401) unauthorized();
    forbidden();
  }

  try {
    // Load the owner, borrowers and agents together.
    const [owner, clients, agents] = await Promise.all([
      prisma.user.findUnique({
        where: { id: access.ownerId },
        select: { name: true, email: true },
      }),
      prisma.client.findMany({
        select: {
          id: true,
          clientNumber: true,
          firstName: true,
          lastName: true,
          districtId: true,
          district: { select: { name: true } },
        },
        orderBy: { firstName: "asc" },
      }),
      prisma.loanAgent.findMany({
        select: {
          id: true,
          code: true,
          name: true,
          districtId: true,
          district: { select: { name: true } },
        },
        orderBy: { name: "asc" },
      }),
    ]);

    if (!owner) {
      return (
        <main>
          <h1>Loans temporarily unavailable</h1>
          <p>WHENCE could not load the account details.</p>
        </main>
      );
    }

    return (
      <DashboardShell
        ownerName={owner.name || owner.email}
        activePage="loans"
      >
        <LoansManager clients={clients} agents={agents} />
      </DashboardShell>
    );
  } catch {
    return (
      <main>
        <h1>Loans temporarily unavailable</h1>
        <p>WHENCE could not load the loan management data. Please try again later.</p>
      </main>
    );
  }
}
