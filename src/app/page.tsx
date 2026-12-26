
import { prisma } from "@/lib/prisma";
import { forbidden, unauthorized } from "next/navigation";
import { requireOwnerAccess } from "@/lib/owner-authorization";
import { loadDashboardData } from "@/lib/dashboard-data";
import DashboardShell from "@/components/dashboard-shell";

export const dynamic = "force-dynamic";
function DashboardUnavailable() {
  return (
    <main role="status" aria-live="polite">
      <h1>Dashboard temporarily unavailable</h1>
      <p>WHENCE could not verify owner access or load complete dashboard data.</p>
      <p>No financial metrics are available. Please try again later.</p>
    </main>
  );
}

export default async function Home() {
  const result = await loadDashboardData({
    authorize: requireOwnerAccess,
    loadOwner: (ownerId) => prisma.user.findUnique({
      where: { id: ownerId },
      select: { name: true, email: true },
    }),
    countClients: () => prisma.client.count(),
    loadActiveLoans: async () => {
      const loans = await prisma.loan.aggregate({
        where: { status: "ACTIVE" },
        _count: true,
        _sum: { outstandingBalance: true },
      });
      return { count: loans._count, outstanding: loans._sum.outstandingBalance?.toFixed(2) ?? null };
    },
    loadTodayCollections: async () => {
      const payments = await prisma.payment.aggregate({
        where: {
          status: "POSTED",
          paidAt: { gte: new Date(new Date().setHours(0, 0, 0, 0)) },
        },
        _sum: { amount: true },
      });
      return payments._sum.amount?.toFixed(2) ?? null;
    },
  });
  if (result.kind === "denied") {
    if (result.status === 401) unauthorized();
    forbidden();
  }
  if (result.kind === "unavailable") return <DashboardUnavailable />;
  const { owner, ...data } = result.data;

  return <DashboardShell ownerName={owner.name || owner.email}>
      <header className="page-heading"><div><h1>Good morning, {owner.name || "Owner"}.</h1><p>Here is what is happening with your lending business today.</p></div><span className="week-theme">Week at a glance</span></header>
      <section className="metric-grid">
        {[
          ["Clients", data.clients],
          ["Active loans", data.activeLoans],
          ["Outstanding", `ZMW ${data.outstanding}`],
          ["Collections today", `ZMW ${data.today}`],
        ].map(([label, value]) => (
          <article key={String(label)}>
            <small>{label}</small>
            <strong>{value}</strong>
          </article>
        ))}
      </section><div className="notice"><strong>Dashboard overview</strong><span>Live figures from your WHENCE database. Other modules are marked Coming Soon until their frontend pages are available.</span></div>
    </DashboardShell>;
}
