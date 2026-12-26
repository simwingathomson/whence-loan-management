import { redirect } from "next/navigation";
import DashboardShell from "@/components/dashboard-shell";
import NotificationsManager from "@/components/notifications-manager";
import { requireOwnerAccess } from "@/lib/owner-authorization";
import { prisma } from "@/lib/prisma";

export default async function NotificationsPage() {
  const access = await requireOwnerAccess();

  if (!access.authorized) {
    redirect(access.status === 401 ? "/login" : "/forbidden");
  }

  const [owner, clients] = await Promise.all([
    prisma.user.findUnique({
      where: { id: access.ownerId },
      select: { name: true },
    }),
    prisma.client.findMany({
      orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
      select: {
        id: true,
        clientNumber: true,
        firstName: true,
        lastName: true,
        phone: true,
      },
    }),
  ]);

  return (
    <DashboardShell
      activePage="notifications"
      ownerName={owner?.name ?? "Owner"}
    >
      <NotificationsManager clients={clients} />
    </DashboardShell>
  );
}