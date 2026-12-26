
import { prisma } from "@/lib/prisma";
import { forbidden, unauthorized } from "next/navigation";
import { requireOwnerAccess } from "@/lib/owner-authorization";
import DashboardShell from "@/components/dashboard-shell";
import PaymentsManager from "@/components/payments-manager";

export const dynamic = "force-dynamic";

export default async function PaymentsPage() {
  const access = await requireOwnerAccess();

  if (!access.authorized) {
    if (access.status === 401) unauthorized();
    forbidden();
  }

  try {
    const owner = await prisma.user.findUnique({
      where: { id: access.ownerId },
      select: { name: true, email: true },
    });

    if (!owner) {
      return (
        <main>
          <h1>Payments temporarily unavailable</h1>
          <p>WHENCE could not load the account details.</p>
        </main>
      );
    }

    return (
      <DashboardShell
        ownerName={owner.name || owner.email}
        activePage="payments"
      >
        <PaymentsManager />
      </DashboardShell>
    );
  } catch {
    return (
      <main>
        <h1>Payments temporarily unavailable</h1>
        <p>WHENCE could not load payment management data.</p>
      </main>
    );
  }
}
