
import { prisma } from "@/lib/prisma";
import { forbidden, unauthorized } from "next/navigation";
import { requireOwnerAccess } from "@/lib/owner-authorization";
import DashboardShell from "@/components/dashboard-shell";
import ClientsManager from "@/components/clients-manager";

export const dynamic = "force-dynamic";

export default async function ClientsPage() {
  const access = await requireOwnerAccess();

  if (!access.authorized) {
    if (access.status === 401) unauthorized();
    forbidden();
  }

  try {
    const [owner, districts, agents] = await Promise.all([
      prisma.user.findUnique({
        where: { id: access.ownerId },
        select: { name: true, email: true },
      }),
      prisma.district.findMany({
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      }),
      prisma.loanAgent.findMany({
        select: { id: true, name: true, code: true, districtId: true },
        orderBy: { name: "asc" },
      }),
    ]);

    if (!owner) {
      return (
        <main>
          <h1>Clients temporarily unavailable</h1>
          <p>WHENCE could not load the account details.</p>
        </main>
      );
    }

    return (
      <DashboardShell ownerName={owner.name || owner.email} activePage="clients">
        <ClientsManager districts={districts} agents={agents} />
      </DashboardShell>
    );
  } catch {
    return (
      <main>
        <h1>Clients temporarily unavailable</h1>
        <p>WHENCE could not load the client management data. Please try again later.</p>
      </main>
    );
  }
}
